import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import { isUnserved, UNSERVED } from '../../../../../application/fleet/read.ts';
import { engineFleet } from '../fleet.ts';
import { clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';

// value: an engine whose fleet was told, so the adapter knows this device and its machines.
function told(): { readonly engine: ReturnType<typeof holding>; readonly fleet: Fleet } {
    const engine = holding();
    const fleet = engineFleet({ timer: clock(), transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
    return { engine, fleet };
}

const GB = 1024 ** 3;

describe('exposed', () => {
    test("storage.show is asked of the machine, and its megabytes are said in GB: its caches, the rest, what is free", () => {
        // Given - an engine that knows development-linux
        const { engine, fleet } = told();

        // When - its storage is read and the engine answers
        const reads = heard(fleet.storage('m1'));
        engine.of('storage.show')[0]?.tell(
            line({
                answer: {
                    free: 51_200,
                    images: 0,
                    machine: 'development-linux',
                    rebuilt: [
                        { goes: 'the npm cache', plugin: 'npm', size: 2048 },
                        { goes: 'the bun cache', plugin: 'bun', size: 1024 },
                    ],
                    unread: [],
                    used: 71_680,
                },
            }),
        );

        // Then - asked by its id with no word, 120 GB in all
        expect(engine.of('storage.show').map(({ input, word }) => [input, word])).toStrictEqual([
            [{ machine: 'm1' }, {}],
        ]);
        expect(reads[0]).toStrictEqual({ kind: 'waiting' });
        expect(valueOf(last(reads))).toStrictEqual({
            free: 50,
            parts: [{ name: 'Caches', size: 3 }],
            rest: { name: 'Everything else', size: 67 },
            total: 120,
        });
    });

    test('this device is asked with no machine named; a paired device and its machines are unserved, and nothing is asked', () => {
        // Given - an engine that knows this device, and a place it does not hold
        const { engine, fleet } = told();

        // When - this device's storage is read, then a stranger's reads
        heard(fleet.storage('this-mac'));
        const strangers: unknown[] = [
            valueOf(last(heard(fleet.storage('macbook-pro')))),
            valueOf(last(heard(fleet.network('macbook-pro')))),
            valueOf(last(heard(fleet.accounts('macbook-pro')))),
            valueOf(last(heard(fleet.servers('macbook-pro')))),
            valueOf(last(heard(fleet.awake('macbook-pro')))),
            valueOf(last(heard(fleet.passwords('macbook-pro')))),
            valueOf(last(heard(fleet.usage('macbook-pro', 'cpu', '1h')))),
        ];

        // Then - one call, with an empty input; every stranger unserved
        expect(engine.of('storage.show').map(({ input }) => input)).toStrictEqual([{}]);
        expect(strangers.map((one) => isUnserved(one))).toStrictEqual(
            strangers.map(() => true),
        );
        expect(
            engine.asked.filter((one) => one.call !== 'machines.watch').map((one) => one.call),
        ).toStrictEqual(['devices.list', 'machines.show', 'storage.show']);
    });

    test('ports.list is asked with the local ports too; its program and what it is are unserved, as is the sign-in', () => {
        // Given - an engine that knows development-linux
        const { engine, fleet } = told();

        // When - its network is read
        const reads = heard(fleet.network('m1'));
        engine.of('ports.list')[0]?.tell(
            line({
                answer: {
                    declared: [],
                    https: true,
                    listening: [
                        { on: ['127.0.0.1'], port: 5432, reach: 'local' },
                        { on: ['0.0.0.0'], port: 5173, reach: 'private' },
                        { on: ['0.0.0.0'], port: 8080, reach: 'needs-you' },
                    ],
                    machine: 'development-linux',
                    owed: [],
                    shares: [],
                },
            }),
        );

        // Then - who reaches each in the window's words, the unmeasured unserved
        expect(engine.of('ports.list')[0]?.input).toStrictEqual({ all: 'true', machine: 'm1' });
        const network = valueOf(last(reads));
        if (isUnserved(network)) {
            throw new Error('served');
        }
        expect(network.ports.map((one) => [one.port, one.reach])).toStrictEqual([
            [5432, 'this machine only'],
            [5173, 'the tailnet'],
            [8080, 'needs you'],
        ]);
        expect(network.ports.every((one) => isUnserved(one.program) && isUnserved(one.what))).toBe(
            true,
        );
        expect(isUnserved(network.signIn)).toBe(true);
    });

    test('a reach the window has no word for is a document it cannot read, never a guess', () => {
        // Given - an engine that knows development-linux
        const { engine, fleet } = told();

        // When - a port says a reach of another tree
        const reads = heard(fleet.network('m1'));
        engine.of('ports.list')[0]?.tell(
            line({
                answer: {
                    declared: [],
                    https: true,
                    listening: [{ on: [], port: 22, reach: 'galaxy' }],
                    machine: 'development-linux',
                    owed: [],
                    shares: [],
                },
            }),
        );

        // Then - unread, with why
        expect(last(reads)?.kind).toBe('unread');
    });

    test('accounts.list says who is signed in to each service, and which is signed out', () => {
        // Given - an engine that knows development-linux
        const { engine, fleet } = told();

        // When - its accounts are read
        const reads = heard(fleet.accounts('m1'));
        engine.of('accounts.list')[0]?.tell(
            line({
                answer: {
                    machine: 'development-linux',
                    signins: [
                        { label: 'GitHub', provider: 'gh', state: 'signed-in', who: 'octo' },
                        { label: 'npm', provider: 'npm', state: 'signed-out', who: '' },
                        { label: 'Claude', provider: 'claude', state: 'expired', who: '' },
                    ],
                },
            }),
        );

        // Then - each service, its sentence, whether it is signed in
        expect(valueOf(last(reads))).toStrictEqual([
            { id: 'gh', name: 'GitHub', said: 'Signed in as octo', signedIn: true },
            { id: 'npm', name: 'npm', said: 'Signed out', signedIn: false },
            { id: 'claude', name: 'Claude', said: 'Its sign-in expired', signedIn: false },
        ]);
    });

    test('servers.list says whether the machine is a server and what its check answered; its uptime and its latency are unserved', () => {
        // Given - an engine that knows development-linux
        const { engine, fleet } = told();

        // When - the machine's serving is read twice: a server whose check answers, then no server at all
        const served = heard(fleet.servers('m1'));
        engine.of('servers.list')[0]?.tell(
            line({
                answer: {
                    servers: [
                        {
                            check: 'https://web.example/health',
                            health: 'answers',
                            machine: 'development-linux',
                            server: true,
                            up: true,
                        },
                    ],
                },
            }),
        );
        const none = heard(fleet.servers('m1'));
        engine.of('servers.list')[1]?.tell(line({ answer: { servers: [] } }));

        // Then - the check's word and when it was asked; then not a server
        const serving = valueOf(last(served));
        if (isUnserved(serving)) {
            throw new Error('served');
        }
        expect([serving.server, serving.health, serving.checked]).toStrictEqual([
            true,
            'its check answers',
            Date.parse('2026-12-13T10:00:00Z'),
        ]);
        expect([isUnserved(serving.uptime), isUnserved(serving.answersIn)]).toStrictEqual([
            true,
            true,
        ]);
        const not = valueOf(last(none));
        expect(isUnserved(not) ? undefined : not.server).toBe(false);
    });

    test('awake.show says until when this device is kept awake and how it is powered, or that it may sleep', () => {
        // Given - an engine that knows this device
        const { engine, fleet } = told();

        // When - it is read kept for two more hours, then not kept
        const kept = heard(fleet.awake('this-mac'));
        engine.of('awake.show')[0]?.tell(
            line({
                answer: {
                    battery: true,
                    kept: { battery: false, for: 14_400, left: 7200, lid: false },
                    machine: 'this-mac',
                    'on-battery': false,
                    percent: 80,
                },
            }),
        );
        const free = heard(fleet.awake('this-mac'));
        engine.of('awake.show')[1]?.tell(
            line({
                answer: {
                    battery: false,
                    kept: null,
                    machine: 'this-mac',
                    'on-battery': false,
                    percent: 0,
                },
            }),
        );

        // Then - until two hours past the read, on the clock of the window; then may sleep
        expect(engine.of('awake.show')[0]?.input).toStrictEqual({});
        const until = new Date(Date.parse('2026-12-13T12:00:00Z'));
        const hour = `${String(until.getHours()).padStart(2, '0')}:00`;
        expect(valueOf(last(kept))).toStrictEqual({
            kept: { at: hour, kind: 'until' },
            power: 'Plugged in, 80 %',
        });
        expect(valueOf(last(free))).toStrictEqual({
            kept: { kind: 'may-sleep' },
            power: 'Plugged in',
        });
    });

    test('activity.show serves the usage series: how busy it was and the memory it held, a sample never read a gap', () => {
        // Given - an engine that knows development-linux
        const { engine, fleet } = told();
        const samples = [
            { at: '2026-12-13T09:57:00Z', busy: 12, memory: { total: 16 * GB, used: 4 * GB } },
            { at: '2026-12-13T09:58:00Z', unread: 'the machine did not answer' },
            { at: '2026-12-13T09:59:00Z', busy: 140, memory: { total: 16 * GB, used: 8 * GB } },
        ];
        const answer = { machine: 'development-linux', rates: [], samples, span: '6m' };

        // When - its CPU then its memory are read over six minutes
        const cpu = heard(fleet.usage('m1', 'cpu', '6m'));
        engine.of('activity.show')[0]?.tell(line({ answer }));
        const memory = heard(fleet.usage('m1', 'memory', '6m'));
        engine.of('activity.show')[1]?.tell(line({ answer }));

        // Then - asked by its span; the gap named, never a zero; the scale the processors' whole or its peak
        expect(engine.of('activity.show')[0]?.input).toStrictEqual({ machine: 'm1', span: '6m' });
        expect(valueOf(last(cpu))).toStrictEqual({ bars: [12, 12, 140], gaps: [1], max: 140 });
        expect(valueOf(last(memory))).toStrictEqual({ bars: [4, 4, 8], gaps: [1], max: 16 });
    });

    test('a day of samples is drawn in sixty bars, each the peak of its minutes', () => {
        // Given - an engine that kept a day of samples, one a minute
        const { engine, fleet } = told();
        const samples = Array.from({ length: 1440 }, (_, at) => ({
            at: '2026-12-13T09:59:00Z',
            busy: at % 24 === 23 ? 90 : 10,
        }));

        // When - its CPU is read over a day
        const cpu = heard(fleet.usage('m1', 'cpu', '24h'));
        engine
            .of('activity.show')[0]
            ?.tell(line({ answer: { machine: 'x', rates: [], samples, span: '24h' } }));

        // Then - sixty bars, each its bucket's peak
        const series = valueOf(last(cpu));
        if (isUnserved(series)) {
            throw new Error('served');
        }
        expect([series.bars.length, new Set(series.bars)]).toStrictEqual([60, new Set([90])]);
    });

    test('vault.list crosses as names and kinds alone: a machine sees what it is granted, and no field beyond is kept', () => {
        // Given - an engine whose answer carries, against its contract, a value beside each name
        const { engine, fleet } = told();
        const secrets = [
            {
                added: '2026-12-01T08:00:00Z',
                granted: ['development-linux'],
                kind: 'token',
                name: 'deploy-token',
                secret: 'hunter2-secret',
                value: 'hunter2-value',
            },
            {
                added: '2026-12-02T08:00:00Z',
                granted: [],
                kind: 'key',
                name: 'tailscale-key',
                value: 'hunter2-other',
            },
        ];

        // When - the machine's passwords are read, then this device's
        const machine = heard(fleet.passwords('m1'));
        engine.of('vault.list')[0]?.tell(line({ answer: { secrets } }));
        const device = heard(fleet.passwords('this-mac'));
        engine.of('vault.list')[1]?.tell(line({ answer: { secrets } }));

        // Then - asked with nothing; the machine's one, the device's two; no value anywhere in what was read
        expect(engine.of('vault.list').map(({ input, word }) => [input, word])).toStrictEqual([
            [{}, {}],
            [{}, {}],
        ]);
        const [one] = [valueOf(last(machine))].flat();
        expect(one === undefined || isUnserved(one) ? [] : Object.keys(one).toSorted()).toStrictEqual(
            ['kind', 'name', 'purpose'],
        );
        expect(JSON.stringify(valueOf(last(machine)))).toBe(
            JSON.stringify([{ kind: 'token', name: 'deploy-token', purpose: UNSERVED }]),
        );
        expect(
            [valueOf(last(device))].flat().map((each) => (isUnserved(each) ? '' : each.name)),
        ).toStrictEqual(['deploy-token', 'tailscale-key']);
        expect(JSON.stringify([machine, device])).not.toContain('hunter2');
    });

    test("the vault's row declares a name, a kind, who it is granted to and when it was kept, and no value", () => {
        // Given - the contract of vault.list, as the engine of this tree declares it
        const contract = readFileSync(
            new URL('../../../../../../../../core/engine/vault/contract/vault.ts', import.meta.url),
            'utf8',
        );

        // When - the fields of its row are read
        const row = /wire\.document\('VaultRow', \{(?<fields>[^}]*)\}/u.exec(contract)?.groups
            ?.fields;
        const fields = Array.from(
            (row ?? '').matchAll(/(?<name>[\w-]+): wire\./gu),
            (found) => found.groups?.name ?? '',
        );

        // Then - four fields, none a value; and the call is a read
        expect(fields.toSorted()).toStrictEqual(['added', 'granted', 'kind', 'name']);
        expect(contract).toMatch(/mark: 'reads',\s+name: 'vault\.list'/u);
    });

    test('a read the engine refuses is unread in its sentence, and one it breaks on keeps nothing', () => {
        // Given - an engine that knows development-linux
        const { engine, fleet } = told();

        // When - its storage is read and the engine refuses
        const reads = heard(fleet.storage('m1'));
        engine.of('storage.show')[0]?.tell(
            line({
                failure: {
                    code: 'storage.unreadable',
                    when: 'the disk of the machine could not be read',
                },
            }),
        );

        // Then - unread, in the engine's words
        expect(last(reads)).toStrictEqual({
            kind: 'unread',
            said: 'the disk of the machine could not be read',
        });
    });

    test('none of the reads of what an extension exposes carries a word', () => {
        // Given - an engine that knows this device and development-linux
        const { engine, fleet } = told();

        // When - every one is read
        heard(fleet.storage('m1'));
        heard(fleet.network('m1'));
        heard(fleet.accounts('m1'));
        heard(fleet.servers('m1'));
        heard(fleet.awake('this-mac'));
        heard(fleet.passwords('m1'));
        heard(fleet.usage('m1', 'cpu', '1h'));

        // Then - seven calls, each with an empty word
        const asked = engine.asked.filter(
            (one) => !['devices.list', 'machines.show', 'machines.watch'].includes(one.call),
        );
        expect(asked.map((one) => one.call).toSorted()).toStrictEqual([
            'accounts.list',
            'activity.show',
            'awake.show',
            'ports.list',
            'servers.list',
            'storage.show',
            'vault.list',
        ]);
        expect(asked.every((one) => JSON.stringify(one.word) === '{}')).toBe(true);
    });
});
