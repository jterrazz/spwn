import { describe, expect, test } from 'vitest';

import type { Device } from '../../../../../application/fleet/model.ts';
import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Heard, Timer, Transport, Word } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';

// value: the calls asked of an engine that holds each until a proof tells it what to say.
type Held = {
    readonly call: string;
    readonly hung: () => boolean;
    readonly input: unknown;
    readonly tell: (heard: Heard) => void;
    readonly word: undefined | Word;
};

function holding(): { readonly asked: Held[]; readonly of: (call: string) => Held[]; readonly transport: Transport } {
    const asked: Held[] = [];
    return {
        asked,
        of: (call) => asked.filter((one) => one.call === call),
        transport: (call, input, tell, word) => {
            let hung = false;
            asked.push({ call, hung: () => hung, input, tell, word });
            return () => {
                hung = true;
            };
        },
    };
}

// value: a clock whose waits run only when a proof moves it.
function clock(): Timer & { readonly pass: (ms: number) => void } {
    let at = 0;
    let waits: { at: number; then: () => void }[] = [];
    return {
        after: (ms, then) => {
            const wait = { at: at + ms, then };
            waits.push(wait);
            return () => {
                waits = waits.filter((one) => one !== wait);
            };
        },
        now: () => new Date(Date.parse('2026-12-13T14:00:00') + at),
        pass: (ms) => {
            at += ms;
            const due = waits.filter((one) => one.at <= at);
            waits = waits.filter((one) => one.at > at);
            for (const one of due) {
                one.then();
            }
        },
    };
}

const line = (value: unknown): Heard => ({ kind: 'line', line: JSON.stringify(value) });
const ABSENT: Heard = { at: '/x/engine.sock', kind: 'absent', said: 'no' };

function heard<T>(follow: Follow<T>): Read<T>[] {
    const all: Read<T>[] = [];
    follow((read) => {
        all.push(read);
    });
    return all;
}

function last<T>(reads: readonly Read<T>[]): Read<T> | undefined {
    return reads.at(-1);
}

function valueOf<T>(read: Read<T> | undefined): T {
    if (read?.kind !== 'read') {
        throw new Error(`not read: ${read?.kind}`);
    }
    return read.value;
}

const FLEET = {
    machines: [
        { id: 'this-mac', kind: 'this-mac', name: 'this-mac', state: 'running', title: 'Mac mini' },
        { disk: 120, id: 'm1', name: 'development-linux', state: 'running' },
        { ephemeral: true, id: 'm2', name: 'tmp-bench4', state: 'stopped' },
    ],
};

describe('the devices, from machines.watch, machines.show and devices.list', () => {
    test('this device carries the machines the watch tells, each completed once by machines.show', () => {
        // Given - an engine whose watch tells the fleet
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });
        const reads = heard(fleet.devices);

        // When - the watch tells one document, then machines.show answers the first machine
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        engine.of('machines.show')[0]?.tell(line({ answer: { cpus: 8, id: 'm1', memory: 16_384, name: 'development-linux', pages: [], state: 'running' } }));
        engine.of('devices.list')[0]?.tell(line({ answer: { broken: [], changed: false, devices: [{ channels: [], fingerprint: 'SHA256:x', name: 'macbook-pro', paired: '2026-12-01T00:00:00Z' }], fingerprint: 'SHA256:y', unchecked: false } }));

        // Then - this device, its machines with what the engine served, a paired device with its machines unserved
        const devices = valueOf(last(reads));
        const here = devices[0] as Device;
        const machines = servedOf(here.machines) ?? [];
        expect([here.id, here.name, here.local]).toStrictEqual(['this-mac', 'Mac mini', true]);
        expect(machines.map((m) => [m.id, m.name, m.power, servedOf(m.disk), servedOf(m.life), servedOf(m.memory), servedOf(m.cpus)])).toStrictEqual([
            ['m1', 'development-linux', 'running', 120, 'kept', 16, 8],
            ['m2', 'tmp-bench4', 'stopped', undefined, 'temporary', undefined, undefined],
        ]);
        expect(engine.of('machines.show').map(({ input }) => input)).toStrictEqual([{ name: 'm1' }, { name: 'm2' }]);
        expect(isUnserved(machines[0]?.agent)).toBe(true);
        expect(isUnserved(machines[0]?.cpu)).toBe(true);
        const paired = devices[1] as Device;
        expect([paired.name, paired.local, isUnserved(paired.machines), isUnserved(paired.reach)]).toStrictEqual(['macbook-pro', false, true, true]);
    });

    test('a watch that breaks after it told keeps the devices, said kept; one never told says why', () => {
        // Given - two engines, one that told the fleet
        const told = holding();
        const never = holding();
        const keptReads = heard(engineFleet({ timer: clock(), transport: told.transport }).devices);
        const unreadReads = heard(engineFleet({ timer: clock(), transport: never.transport }).devices);
        told.of('machines.watch')[0]?.tell(line({ each: FLEET }));

        // When - both go absent
        told.of('machines.watch')[0]?.tell(ABSENT);
        never.of('machines.watch')[0]?.tell(ABSENT);

        // Then - kept, and unread with the window's words for an absent engine
        expect(last(keptReads)).toMatchObject({ kept: true, kind: 'read' });
        expect(last(unreadReads)).toStrictEqual({ kind: 'unread', said: 'no engine answers' });
    });

    test('a refusal of the watch is said in the engine\'s words', () => {
        // Given - an engine that refuses the watch
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);

        // When - it refuses
        engine.of('machines.watch')[0]?.tell(line({ failure: { code: 'machine.host-failed', when: 'the host is unplugged' } }));

        // Then - its sentence
        expect(last(reads)).toStrictEqual({ kind: 'unread', said: 'the host is unplugged' });
    });

    test('a fleet document this desktop cannot read is unread, never a guess', () => {
        // Given - an engine that tells a machine with no id
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);

        // When - it tells it
        engine.of('machines.watch')[0]?.tell(line({ each: { machines: [{ name: 'x', state: 'running' }] } }));

        // Then - unread
        expect(last(reads)?.kind).toBe('unread');
    });
});

describe('the needs, from needs.list, read on demand and never in a loop', () => {
    const NEEDS = {
        counts: [],
        needs: [
            { check: 'agent', cleared: false, fix: { arguments: { name: 'tmp-desktop1-build' }, call: 'machines.restart' }, from: 'mini', id: 'n1', machine: 'tmp-desktop1-build', repair: 'restart it', says: 'stopped answering', tone: 'bad', unread: false },
            { check: 'updates', cleared: false, from: 'mini', id: 'n2', machine: 'macbook-pro', repair: 'In System Settings › General › Software Update', says: 'macOS 26.2 waits to be installed', tone: 'warn', unread: false },
            { check: 'x', cleared: true, from: 'mini', id: 'n3', machine: 'dev', repair: 'r', says: 's', tone: 'bad', unread: false },
        ],
    };

    test('bad is now and warn is soon; a fix is a confirmed act named by its call, a repair in words a place', () => {
        // Given - an engine with two needs and one cleared
        const engine = holding();
        const time = clock();
        const reads = heard(engineFleet({ timer: time, transport: engine.transport }).needs);

        // When - it answers, then a long time passes
        engine.of('needs.list')[0]?.tell(line({ answer: NEEDS }));
        time.pass(600_000);

        // Then - two needs in their bands, asked once with no input
        expect(valueOf(last(reads))).toStrictEqual([
            { band: 'now', id: 'n1', machine: 'tmp-desktop1-build', resolution: { call: { inputs: { name: 'tmp-desktop1-build' }, name: 'machines.restart' }, kind: 'act', verb: 'Restart…' }, sentence: 'restart it', text: 'stopped answering' },
            { band: 'will', id: 'n2', machine: 'macbook-pro', resolution: { kind: 'place', where: 'In System Settings › General › Software Update' }, sentence: 'In System Settings › General › Software Update', text: 'macOS 26.2 waits to be installed' },
        ]);
        expect(engine.of('needs.list').map(({ input, word }) => [input, word])).toStrictEqual([[{}, {}]]);
    });

    test('a need in a tone no engine says makes the needs unread, never a band guessed', () => {
        // Given - an engine that answers a tone of its own
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).needs);

        // When - it answers
        engine.of('needs.list')[0]?.tell(line({ answer: { counts: [], needs: [{ ...NEEDS.needs[0], tone: 'loud' }] } }));

        // Then - unread
        expect(last(reads)?.kind).toBe('unread');
    });
});

describe('the reads read once', () => {
    test('library.list: each file of each source an entry, the fixture\'s inventions unserved', () => {
        // Given - an engine with a Library
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).library);

        // When - it answers its tree
        engine.of('library.list')[0]?.tell(line({ answer: { sources: [{ kinds: [{ files: [{ name: '@spwn/software-developer', summary: 'Clones, builds, tests.' }], kind: 'machinefile' }], source: 'spwn' }] } }));

        // Then - one entry
        const [entry] = valueOf(last(reads));
        expect([entry?.id, entry?.name, entry?.sentence, entry?.source, entry?.kind]).toStrictEqual(['@spwn/software-developer', '@spwn/software-developer', 'Clones, builds, tests.', 'spwn', 'machinefile']);
        expect([entry?.tags, entry?.proof, entry?.memory].every(isUnserved)).toBe(true);
    });

    test('machinefile.list: asked once per open tab, on its machine; its checks unserved', () => {
        // Given - an engine
        const engine = holding();
        const time = clock();
        const reads = heard(engineFleet({ timer: time, transport: engine.transport }).machinefile('dev'));

        // When - it answers, and time passes
        engine.of('machinefile.list')[0]?.tell(line({ answer: { files: [{ file: 'webdev.yaml', matches: false, source: 'project' }], machine: 'dev' } }));
        time.pass(600_000);

        // Then - the file and its verdict, asked once on dev
        const file = valueOf(last(reads));
        expect([file.machine, file.file, file.source, file.matches]).toStrictEqual(['dev', 'webdev.yaml', 'project', false]);
        expect(isUnserved(file.checks)).toBe(true);
        expect(engine.of('machinefile.list').map(({ input }) => input)).toStrictEqual([{ machine: 'dev' }]);
    });

    test('extensions.list: each extension by its name and summary, its levels unserved', () => {
        // Given - an engine
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).extensions);

        // When - it answers one extension
        engine.of('extensions.list')[0]?.tell(line({ answer: { api: 38, extensions: [{ calls: [], checks: [], grants: [], histories: [], jobs: [], keys: [], kinds: [], name: 'storage', pages: [{ call: 'storage.page', icon: 'disk', id: 'storage', order: 1, pattern: 'machine/*/storage', title: 'Storage' }], status: 'living', summary: 'Disks.' }] } }));

        // Then - the extension
        const [extension] = valueOf(last(reads));
        expect([extension?.id, extension?.name, extension?.icon, extension?.summary, extension?.tab]).toStrictEqual(['storage', 'Storage', 'disk', 'Disks.', true]);
        expect(isUnserved(extension?.levels)).toBe(true);
    });

    test('the reads no engine call serves answer unserved at once, and ask nothing', () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // Then - health, rules, journal and usage unserved, nothing asked for them
        for (const follow of [fleet.health, fleet.rules, fleet.journal, fleet.usage('dev', 'cpu', '1h')] as Follow<unknown>[]) {
            expect(isUnserved(valueOf(last(heard(follow))))).toBe(true);
        }
        expect(engine.asked).toStrictEqual([]);
    });
});

describe('the operations, from operations.list then operations.watch', () => {
    test('each operation the engine tells, its step the one running, its steps\' usual length unserved', () => {
        // Given - an engine
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).operations);
        const operation = {
            by: 'desktop',
            call: 'machines.create',
            cancellable: true,
            id: 'op1',
            label: 'Spawning dev-2…',
            started: 1000,
            state: 'running',
            steps: [
                { name: 'The system image', state: 'done' },
                { name: 'Boot', state: 'running' },
            ],
            target: { kind: 'machine', name: 'dev-2' },
        };

        // When - the list answers it
        engine.of('operations.list')[0]?.tell(line({ answer: { operations: [operation] } }));

        // Then - one spawn on step 1
        const [one] = valueOf(last(reads));
        expect([one?.id, one?.label, one?.target, one?.step, one?.spawn, one?.cancellable]).toStrictEqual(['op1', 'Spawning dev-2…', 'dev-2', 1, true, true]);
        expect(one?.steps.every((step) => isUnserved(step.usual))).toBe(true);
    });
});

describe('an act', () => {
    test('is asked once with its word, and what it became is said', async () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - a stop is run with the yes, then a delete with the name typed, and the engine answers both
        const stopped = fleet.run({ inputs: { names: ['development-linux'] }, name: 'machines.stop' }, { kind: 'yes' });
        engine.of('machines.stop')[0]?.tell(line({ answer: { id: 'm1', name: 'development-linux', state: 'stopped' } }));
        const deleted = fleet.run({ inputs: { name: 'dev' }, name: 'machines.delete' }, { kind: 'typed', name: 'dev' });
        engine.of('machines.delete')[0]?.tell(line({ failure: { code: 'machine.no-machine', when: 'no machine is named dev' } }));

        // Then - the word carried, the outcome said
        expect(engine.of('machines.stop').map(({ input, word }) => [input, word])).toStrictEqual([[{ name: 'development-linux' }, { confirmed: true, target: 'development-linux' }]]);
        expect(engine.of('machines.delete').map(({ word }) => word)).toStrictEqual([{ target: 'dev', typed: 'dev' }]);
        await expect(stopped).resolves.toStrictEqual({ kind: 'done', said: 'Stopped development-linux' });
        await expect(deleted).resolves.toStrictEqual({ kind: 'refused', said: 'no machine is named dev' });
    });

    test('a call no engine has is never asked, and is refused as not built', async () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - a rebuild is run
        const ran = await fleet.run({ inputs: { name: 'dev' }, name: 'machines.rebuild' }, { kind: 'typed', name: 'dev' });

        // Then - nothing asked
        expect(ran).toStrictEqual({ kind: 'refused', said: 'not built yet' });
        expect(engine.asked).toStrictEqual([]);
        expect(fleet.built('machines.rebuild')).toBe(false);
    });
});
