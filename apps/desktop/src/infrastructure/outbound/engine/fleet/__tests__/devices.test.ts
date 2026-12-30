import { describe, expect, test } from 'vitest';

import type { Device } from '../../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { nextEngine } from '../../engine.ts';
import { actsOf } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import {
    ABSENT,
    changed,
    clock,
    eyes,
    FLEET,
    heard,
    holding,
    last,
    line,
    timeOf,
    valueOf,
} from './bench.ts';

const SHOWN = {
    cpus: 8,
    id: 'm1',
    memory: 16_384,
    name: 'domekitchen-linux',
    pages: [],
    state: 'running',
};

const PAIRED = {
    broken: [],
    changed: false,
    devices: [
        {
            channels: [],
            fingerprint: 'SHA256:x',
            name: 'macbook-pro',
            paired: '2026-12-01T00:00:00Z',
        },
    ],
    fingerprint: 'SHA256:y',
    unchecked: false,
};

const STOP = { inputs: { names: ['m1'] }, name: 'machines.stop' };

// value: whether the page dates and greys the list, and what it says of why.
const drawn = (reads: readonly Read<readonly Device[]>[]) => {
    const read = last(reads);
    return read?.kind === 'read' ? [read.kept, read.refresh?.kind] : [];
};

// value: a window that drew the list the engine told at revision 7 of its run e1.
async function drawing() {
    const [engine, timer, { see, visibility }] = [holding(), clock(), eyes()];
    const fleet = engineFleet({ acts: actsOf(), timer, transport: engine.transport, visibility });
    const reads = heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    await changed(engine, 'machines.list', { answer: FLEET }, { rev: 7 });
    timer.pass(1000);
    return { engine, fleet, reads, see, timer };
}

const lists = (engine: ReturnType<typeof holding>) => engine.of('machines.list').at(-1);

describe('devices', () => {
    test('this device carries the machines the watch tells, each completed once by machines.show', () => {
        // Given - an engine whose watch tells the fleet
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);

        // When - the watch tells one document, then machines.show answers the first machine
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        engine.of('machines.show')[0]?.tell(line({ answer: SHOWN }));

        // Then - this device, and its machines with what the engine served
        const [here] = valueOf(last(reads));
        const machines = servedOf(here?.machines) ?? [];
        expect([here?.id, here?.name, here?.local]).toStrictEqual(['this-mac', 'Mac mini', true]);
        expect(
            machines.map((m) => [
                m.id,
                m.name,
                m.power,
                servedOf(m.disk),
                servedOf(m.life),
                servedOf(m.memory),
                servedOf(m.cpus),
            ]),
        ).toStrictEqual([
            ['m1', 'domekitchen-linux', 'running', 120, 'kept', 16, 8],
            ['m2', 'tmp-bench9', 'stopped', undefined, 'temporary', undefined, undefined],
        ]);
        expect(engine.of('machines.show').map(({ input }) => input)).toStrictEqual([
            { name: 'm1' },
            { name: 'm2' },
        ]);
        expect([isUnserved(machines[0]?.agent), isUnserved(machines[0]?.cpu)]).toStrictEqual([
            true,
            true,
        ]);
    });

    test('a paired device of devices.list is drawn with its machines unserved', () => {
        // Given - an engine whose watch tells the fleet
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));

        // When - devices.list answers one paired device
        engine
            .of('devices.list')[0]
            ?.tell(
                line({ answer: { ...PAIRED, linked: [{ name: 'mini', target: 'mini.local' }] } }),
            );

        // Then - the paired device, with its machines and its reach unserved
        const [, paired, linked] = valueOf(last(reads));
        expect([linked?.name, linked?.linked]).toStrictEqual(['mini', true]);
        expect([
            paired?.name,
            paired?.local,
            isUnserved(paired?.machines),
            isUnserved(paired?.reach),
        ]).toStrictEqual(['macbook-pro', false, true, true]);
    });

    test('a watch that breaks after it told keeps the devices, said kept; one never told says why', async () => {
        // Given - two engines, one that told the fleet
        const told = holding();
        const never = holding();
        const keptReads = heard(engineFleet({ timer: clock(), transport: told.transport }).devices);
        const unreadReads = heard(
            engineFleet({ timer: clock(), transport: never.transport }).devices,
        );
        told.of('machines.list')[0]?.tell(line({ answer: FLEET }));

        // When - both go absent
        await Promise.resolve();
        told.of('facts.watch')[0]?.tell(ABSENT);
        never.of('machines.list')[0]?.tell(ABSENT);

        // Then - kept, and unread with the window's words for an absent engine
        expect(last(keptReads)).toMatchObject({ kept: true, kind: 'read' });
        expect(last(unreadReads)).toMatchObject({ kind: 'unread', said: 'no engine answers' });
        expect(last(unreadReads)).toHaveProperty('retry');
    });

    test("a refusal of the watch is said in the engine's words", () => {
        // Given - an engine that refuses the watch
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);

        // When - it refuses
        engine
            .of('machines.list')[0]
            ?.tell(
                line({ failure: { code: 'machine.host-failed', when: 'the host is unplugged' } }),
            );

        // Then - its sentence
        expect(last(reads)).toMatchObject({ kind: 'unread', said: 'the host is unplugged' });
        expect(last(reads)).toHaveProperty('retry');
    });

    // invariant: a watch the engine refused, as for a Mac with no hypervisor installed, is not asked again every two
    // seconds: it waits a minute, while a failure of the moment is asked again at once.
    test(
        'a watch the engine refused is asked again after a minute, never every two seconds',
        refusedWatch,
    );

    // invariant: an act the window ran, answered, may be the repair a refusal waited for, as an install is: the refused
    // watch is asked again at once, never after the rest of its minute.
    test(
        'a watch the engine refused is asked again at once when an act the window ran is answered',
        retryAfterAct,
    );

    test('a fleet document this desktop cannot read is unread, never a guess', () => {
        // Given - an engine that tells a machine with no id
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);

        // When - it tells it
        engine
            .of('machines.list')[0]
            ?.tell(line({ answer: { machines: [{ name: 'x', state: 'running' }] } }));

        // Then - unread
        expect(last(reads)?.kind).toBe('unread');
    });

    test('a list the engine tells as stale stays dated until it is read', async () => {
        // Given - a machine stopped in a terminal while the window was hidden
        const { engine, reads, see, timer } = await drawing();
        const at = timeOf(timer);
        see(false);
        timer.pass(1000);
        see(true);

        // When - the first message holds the list the engine read before that
        await changed(engine, 'machines.list', { answer: FLEET }, { at, rev: 8, stale: true });
        const stale = drawn(reads);
        timer.pass(3000);
        const later = drawn(reads);
        lists(engine)?.tell(line({ answer: FLEET }));

        // Then - it is dated for as long as nothing read it, and no longer
        expect([stale, later]).toStrictEqual([
            [true, undefined],
            [true, undefined],
        ]);
        expect(drawn(reads)).toStrictEqual([false, undefined]);
    });

    test('an engine that starts again leaves the list dated until it read it', async () => {
        // Given - an engine that ended, said so on the page
        const { engine, reads, timer } = await drawing();
        engine.of('facts.watch').at(-1)?.tell(ABSENT);
        const cut = drawn(reads);
        timer.pass(1000);
        await Promise.resolve();

        // When - the next one answers the watch, and holds nothing yet
        const each = {
            epoch: 'e2',
            facts: [],
            gone: [],
            keys: ['checks.list', 'machines.list'],
            whole: true,
        };
        engine.of('facts.watch').at(-1)?.tell(line({ each }));
        const back = drawn(reads);
        await changed(engine, 'machines.list', { answer: FLEET }, { epoch: 'e2', rev: 1 });

        // Then - the date stays until its first list
        expect([cut, back]).toStrictEqual([
            [true, 'unread'],
            [true, undefined],
        ]);
        expect(drawn(reads)).toStrictEqual([false, undefined]);
    });

    test('a true list read again after an act of this window is drawn without a date', async () => {
        // Given - an act answered on a true list
        const { engine, fleet, reads } = await drawing();
        const ran = fleet.run(STOP, { kind: 'yes' });
        engine.of('machines.stop')[0]?.tell(line({ answer: {} }));
        await ran;

        // Then - it is read again, no act may use it, and the page does not flicker
        expect(drawn(reads)).toStrictEqual([false, undefined]);
        expect(fleet.held?.(STOP)).toBe(true);
    });

    test('an act of this window takes no date off a list that had one', async () => {
        // Given - a list still dated, and an act on this Mac
        const { engine, fleet, reads, see } = await drawing();
        see(false);
        see(true);
        const ran = fleet.run({ inputs: { at: '03:00' }, name: 'upkeep.set' }, { kind: 'yes' });
        engine.of('upkeep.set')[0]?.tell(line({ answer: { at: '03:00' } }));
        await ran;

        // Then - it keeps it
        expect(drawn(reads)[0]).toBe(true);
    });

    test('a Mac linked by command is drawn, and a forgotten one leaves, by the watch alone', async () => {
        // Given - an open window whose devices were read
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        engine.of('devices.list')[0]?.tell(line({ answer: PAIRED }));
        const names = (): readonly string[] => valueOf(last(reads)).map(({ name }) => name);
        const drew = [names()];

        // When - a command links a Mac, then forgets it, and the engine tells each
        const linked = [{ name: 'mini', target: 'mini.local' }];
        await changed(engine, 'devices.list', { answer: { ...PAIRED, linked } });
        drew.push(names());
        await changed(engine, 'devices.list', { answer: PAIRED });
        drew.push(names());

        // Then - the page follows both, and asked its list once
        expect(drew).toStrictEqual([
            ['Mac mini', 'macbook-pro'],
            ['Mac mini', 'macbook-pro', 'mini'],
            ['Mac mini', 'macbook-pro'],
        ]);
        expect(engine.of('devices.list')).toHaveLength(1);
    });
});

async function refusedWatch(): Promise<void> {
    // Given - two engines whose watch ends, one refused and one broken
    const [timer, moment] = [clock(), clock()];
    const [engine, failing] = [holding(), holding()];
    heard(engineFleet({ timer, transport: engine.transport }).devices);
    heard(engineFleet({ timer: moment, transport: failing.transport }).devices);
    await Promise.resolve();
    engine
        .of('facts.watch')[0]
        ?.tell(line({ failure: { code: 'facts.closed', type: 'refused', when: 'not here' } }));
    failing.of('facts.watch')[0]?.tell(line({ failure: { code: 'facts.broken', when: 'broken' } }));
    const watches = (): number[] => [engine, failing].map((one) => one.of('facts.watch').length);
    timer.pass(10_000);
    moment.pass(10_000);
    await Promise.resolve();
    const early = watches();
    timer.pass(50_000);
    await Promise.resolve();

    // Then - the broken one is back at once, the refused one after its minute
    expect([early, watches()]).toStrictEqual([
        [1, 2],
        [2, 2],
    ]);
}

async function retryAfterAct(): Promise<void> {
    // Given - a machine watch is waiting after a refusal
    const timer = clock();
    const engine = holding();
    const acts = actsOf();
    const fleet = engineFleet({ acts, timer, transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(
        line({
            failure: {
                code: 'extension.machines-failed',
                holds: { code: 'machine.no-hypervisor', type: 'refused', when: 'no tart' },
                type: 'failed',
                when: 'tart is not installed',
            },
        }),
    );

    const installed = nextEngine(engine.transport, timer, 'Spwn', acts).act({
        arguments: {},
        call: 'hypervisor.install',
        confirmed: { kind: 'yes' },
    });
    engine.of('hypervisor.install')[0]?.tell(line({ answer: { installed: true } }));
    await installed;
    const afterInstall = engine.of('machines.list').length;
    engine.of('machines.list')[1]?.tell(
        line({
            failure: {
                code: 'extension.machines-failed',
                holds: { code: 'machine.no-hypervisor', type: 'refused', when: 'no tart' },
                type: 'failed',
                when: 'tart is not installed',
            },
        }),
    );
    const kept = fleet.run({ inputs: { at: '03:00' }, name: 'upkeep.set' }, { kind: 'yes' });
    engine.of('upkeep.set')[0]?.tell(line({ answer: { at: '03:00' } }));
    await kept;
    const afterUpkeep = engine.of('machines.list').length;
    timer.pass(60_000);

    // Then - completed actions immediately refresh the list without a third periodic retry
    expect([afterInstall, afterUpkeep, engine.of('machines.list').length]).toStrictEqual([2, 3, 3]);
}
