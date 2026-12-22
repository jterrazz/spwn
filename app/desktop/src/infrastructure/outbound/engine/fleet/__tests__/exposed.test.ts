import { describe, expect, test } from 'vitest';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { heard, last, line, readNow, valueOf } from './bench.ts';
import { told } from './told.ts';

function hourly(at: string): string {
    const date = new Date(at);
    return [date.getHours(), date.getMinutes()]
        .map((one) => String(one).padStart(2, '0'))
        .join(':');
}

describe('exposed', () => {
    test('storage.show is asked of the machine, and its megabytes are said in GB: its caches, the rest, what is free', () => {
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
            rebuilt: [
                { name: 'the npm cache', size: 2 },
                { name: 'the bun cache', size: 1 },
            ],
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
            readNow(fleet.storage('macbook-pro')),
            readNow(fleet.network('macbook-pro')),
            readNow(fleet.accounts('macbook-pro')),
            readNow(fleet.servers('macbook-pro')),
            readNow(fleet.awake('macbook-pro')),
            readNow(fleet.passwords('macbook-pro')),
            readNow(fleet.usage('macbook-pro', 'cpu', '1h')),
        ];

        // Then - one call, with an empty input; every stranger unserved
        expect(engine.of('storage.show').map(({ input }) => input)).toStrictEqual([{}]);
        expect(strangers.map((one) => isUnserved(one))).toStrictEqual(strangers.map(() => true));
        expect(
            engine.asked
                .map((one) => one.call)
                .filter(
                    (call) => !['devices.list', 'machines.show', 'machines.watch'].includes(call),
                ),
        ).toStrictEqual(['storage.show']);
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

    test.each([
        [
            { kept: 'kept', next: '', runs: true, why: '' },
            'Spwn starts it again when it stops by itself.',
        ],
        [
            { kept: 'kept', next: '2026-12-13T12:05:00Z', runs: false, why: 'its last start failed' },
            `Its last start failed. Next try at ${hourly('2026-12-13T12:05:00Z')}.`,
        ],
        [
            { kept: 'kept', next: '', runs: false, why: 'this Mac is on its battery' },
            'This Mac is on its battery. Spwn looks again every minute.',
        ],
        [
            { kept: 'stopped', next: '', runs: false, why: '' },
            'You stopped it, so Spwn leaves it stopped until you start it.',
        ],
        [
            { kept: 'stopped', next: '', runs: true, why: '' },
            'It still runs, and Spwn will not start it again once it stops.',
        ],
    ])('servers.list says how a server is kept running: %o', (said, sentence) => {
        // Given - an engine that knows development-linux
        const { engine, fleet } = told();

        // When - it answers a server kept so
        const read = heard(fleet.servers('m1'));
        const server = { check: '', health: 'unset', machine: 'm1', server: true, up: false };
        engine.of('servers.list')[0]?.tell(
            line({ answer: { servers: [{ ...server, ...said }] } }),
        );

        // Then - the page says it in one sentence
        const serving = valueOf(last(read));
        expect(isUnserved(serving) || isUnserved(serving.keeps) || serving.keeps.says).toBe(
            sentence,
        );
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
            power: 'Plugged in, 80%',
        });
        expect(valueOf(last(free))).toStrictEqual({
            kept: { kind: 'may-sleep' },
            power: 'Plugged in',
        });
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

    test('a keep-awake that ends another day says so', () => {
        // Given - a day asked for, just begun
        const { engine, fleet } = told();
        const kept = heard(fleet.awake('this-mac'));
        engine.of('awake.show')[0]?.tell(
            line({
                answer: {
                    battery: false,
                    kept: { battery: false, for: 86_400, left: 86_400, lid: false },
                    machine: 'this-mac',
                    'on-battery': false,
                    percent: 0,
                },
            }),
        );

        // Then - never an hour that reads as the one just past
        const read = valueOf(last(kept));
        expect(isUnserved(read) || read.kept.kind !== 'until' ? undefined : read.kept.at).toMatch(
            /^tomorrow, \d\d:\d\d$/u,
        );
    });

    test('an answer is as old as its reading, or as its hearing when the engine gives no time it can have been', () => {
        // Given - a keep-awake of two hours read a quarter of an hour ago, one undated, one from a clock ahead
        const { engine, fleet } = told();
        const held = { battery: true, kept: { for: 7200, left: 7200 }, percent: 80 };
        const reads = ['2026-12-13T09:45:00.000Z', undefined, '2026-12-13T11:00:00.000Z'].map(
            (at, index) => {
                const all = heard(fleet.awake('this-mac'));
                engine.of('awake.show')[index]?.tell(
                    line({
                        answer: {
                            ...held,
                            kept: { ...held.kept, battery: false, lid: false },
                            machine: 'this-mac',
                            'on-battery': false,
                            ...(at === undefined ? {} : { at }),
                        },
                    }),
                );
                return last(all);
            },
        );

        // Then - the first is dated and ends from its reading, the others from the answer
        const minute = (read: (typeof reads)[number]) =>
            read?.kind === 'read' ? new Date(read.at).toISOString().slice(11, 16) : undefined;
        expect(reads.map(minute)).toStrictEqual(['09:45', '10:00', '10:00']);
        expect(reads.map((read) => /:(?:00|45)"/u.exec(JSON.stringify(read))?.[0])).toStrictEqual([
            ':45"',
            ':00"',
            ':00"',
        ]);
    });
});
