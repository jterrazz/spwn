import { describe, expect, test } from 'vitest';

import { pinnedToUtc } from '../../../../application/fleet/__tests__/zone.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { machineState } from '../../../../application/fleet/rules.ts';
import { fixtureFleet } from '../fleet.ts';
import { clock, fieldsOf, machinesOf, pick, tight, value } from './bench.ts';
import DEMO from './demo.json' with { type: 'json' };

const DEVICE_KEYS = ['name', 'model', 'cpus', 'mem', 'sysmem', 'disk', 'ver', 'reach'] as const;
const MACHINE_KEYS = [
    'host',
    'sys',
    'life',
    'vm',
    'agent',
    'mem',
    'cpus',
    'disk',
    'color',
    'cpu',
    'mf',
    'user',
    'addr',
    'ip',
    'purpose',
    'up',
] as const;

// value: the demo's facts of each id, in the order of the keys given, a missing one as null.
const factsOf = (ids: readonly string[], keys: readonly string[]): readonly unknown[] =>
    ids.map((id) => keys.map((key) => fieldsOf(fieldsOf(DEMO.M)[id])[key] ?? null));

describe('fleet', () => {
    pinnedToUtc();

    test("its devices are the demo's, in its order, with every fact of data.js", () => {
        // Given - the fixture on the demo's hour
        const fleet = fixtureFleet({ timer: clock() });

        // When - the devices are read
        const devices = value(fleet.devices);
        const ids = devices.map(({ id }) => id);

        // Then - each device carries the demo's values, and its free disk
        expect(ids).toStrictEqual(['mac-mini', 'macbook-pro', 'mac-mini-old']);
        expect(
            devices.map((one) =>
                [
                    one.name,
                    one.model,
                    one.cpus,
                    one.memory,
                    one.kept,
                    one.disk,
                    one.version,
                    one.reach,
                ].map((fact) => servedOf(fact) ?? null),
            ),
        ).toStrictEqual(factsOf(ids, DEVICE_KEYS));
        expect(devices.map((one) => one.local)).toStrictEqual(
            ids.map((id) => fieldsOf(fieldsOf(DEMO.M)[id]).local === 1),
        );
        expect(devices.map((one) => servedOf(one.diskFree) ?? null)).toStrictEqual(
            pick(DEMO.disk, ids),
        );
    });

    test("its machines are the demo's, in its order, with every fact of data.js", () => {
        // Given - the fixture on the demo's hour
        const fleet = fixtureFleet({ timer: clock() });

        // When - the machines of every device are read
        const machines = machinesOf(value(fleet.devices));
        const ids = machines.map(({ id }) => id);

        // Then - each machine carries the demo's values, and its free disk
        expect(ids).toStrictEqual(
            Object.keys(DEMO.M).filter((id) => fieldsOf(fieldsOf(DEMO.M)[id]).kind === 'vm'),
        );
        expect(
            machines.map((one) =>
                [
                    one.device,
                    one.system,
                    one.life,
                    one.power,
                    one.agent,
                    one.memory,
                    one.cpus,
                    one.disk,
                    one.colour,
                    one.cpu,
                    one.machinefile,
                    one.user,
                    one.address,
                    one.ip,
                    one.purpose,
                    one.up,
                ].map((fact) => servedOf(fact) ?? null),
            ),
        ).toStrictEqual(factsOf(ids, MACHINE_KEYS));
        expect(machines.map((one) => servedOf(one.diskFree))).toStrictEqual(pick(DEMO.disk, ids));
    });

    test("each machine's state word is the demo's", () => {
        // Given - the fixture's devices
        const devices = value(fixtureFleet({ timer: clock() }).devices);

        // When - every machine's state is read on its device
        const words = machinesOf(devices).flatMap((one) => {
            const on = devices.find(({ id }) => id === one.device);
            if (on === undefined) {
                return [];
            }
            const word = machineState(one, on);
            return [[one.id, [word.key, word.label, word.tone, word.sub ?? null]] as const];
        });

        // Then - the demo's st() of each, but the word, the date and the next step of a Mac that is away
        const away = [
            'Away since Dec 10',
            'Mac mini (old) is away. Check that it is on, awake and connected to the network, then try again.',
        ];
        expect(Object.fromEntries(words)).toStrictEqual(
            Object.fromEntries(
                words.map(([id]) => {
                    const st = fieldsOf(fieldsOf(DEMO.st)[id]);
                    const [label, sub] = st.k === 'away' ? away : [st.label, st.sub ?? null];
                    return [id, [st.k, label, st.tone, sub]];
                }),
            ),
        );
    });

    test("its needs are the demo's, in its order, with their bands, words and verbs", () => {
        // Given - the fixture on the demo's hour
        const fleet = fixtureFleet({ timer: clock() });

        // When - the needs are read
        const needs = value(fleet.needs);

        // Then - each as the demo's needs() says it
        expect(
            needs.map((one) => ({
                band: one.band,
                id: one.id,
                sub: one.sentence,
                text: one.text,
                verb: one.resolution.kind === 'place' ? undefined : servedOf(one.resolution.verb),
                where: one.machine ?? null,
                ...(one.resolution.kind === 'place' ? { loc: one.resolution.where } : {}),
                ...(one.alternative === undefined
                    ? {}
                    : { alt: [one.alternative.label, one.alternative.route] }),
            })),
        ).toStrictEqual(
            DEMO.needs.map((one) => {
                const raw = fieldsOf(one);
                return {
                    band: raw.band,
                    id: raw.id,
                    sub: raw.sub,
                    text: tight(raw.text),
                    verb: raw.verb,
                    where: raw.where,
                    ...(raw.loc === undefined ? {} : { loc: raw.loc }),
                    ...(raw.alt === undefined ? {} : { alt: raw.alt }),
                };
            }),
        );
    });

    test("its Library is the demo's sixteen Machinefiles, each with its facts", () => {
        // Given - the fixture on the demo's hour
        const fleet = fixtureFleet({ timer: clock() });

        // When - the Library is read
        const library = value(fleet.library);

        // Then - ids, names, sentences, tags, memory, proof and file
        expect(
            library.map((one) => [
                one.id,
                one.name,
                one.sentence,
                servedOf(one.tags),
                servedOf(one.memory),
                servedOf(one.proof),
                servedOf(one.file),
            ]),
        ).toStrictEqual(
            DEMO.MF.map((raw) => {
                const one = fieldsOf(raw);
                const proof = one.launch === 1 ? 'proven' : one.ship === 1 ? 'preview' : 'yours';
                return [one.id, one.n, one.d, one.tags, one.mem, proof, one.file];
            }),
        );
    });

    test("a usage series is the demo's seeded one, bar for bar", () => {
        // Given - the fixture on the demo's hour
        const fleet = fixtureFleet({ timer: clock() });

        // When - two series are read
        const cpu = servedOf(value(fleet.usage('development-linux', 'cpu', '1h')));
        const memory = servedOf(value(fleet.usage('mac-mini', 'memory', '1h')));

        // Then - the demo's bars and scale
        expect(cpu).toStrictEqual({
            bars: DEMO.cpu1h.a,
            max: DEMO.cpu1h.max,
            sample: { at: Date.parse('2026-12-13T10:00:00Z'), value: DEMO.cpu1h.a.at(-1) },
        });
        expect(memory).toStrictEqual({
            bars: DEMO.mem.a,
            max: DEMO.mem.max,
            sample: { at: Date.parse('2026-12-13T10:00:00Z'), value: DEMO.mem.a.at(-1) },
        });
    });

    test('an act refused by the variant that refuses is said in a sentence, and changes nothing', async () => {
        // Given - the fixture that refuses every act
        const fleet = fixtureFleet({ refusing: true, timer: clock() });

        // When - a stop is run
        const ran = await fleet.run(
            { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
            { kind: 'yes' },
        );

        // Then - a refusal in words, the machine still running
        expect(ran).toStrictEqual({ kind: 'refused', said: 'The demo refuses every act.' });
        expect(
            machinesOf(value(fleet.devices)).find(({ id }) => id === 'development-linux')?.power,
        ).toBe('running');
    });

    test('the engine-shaped variant draws closed an act whose call no engine has', () => {
        // Given - the variant `unserved`, and the drawn one
        const [unserved, drawn] = [
            fixtureFleet({ timer: clock(), variant: 'unserved' }),
            fixtureFleet({ timer: clock() }),
        ];

        // Then - both disable rebuilding and the engine supports stopping
        expect([
            unserved.built('machines.rebuild'),
            unserved.built('machines.stop'),
            drawn.built('machines.rebuild'),
        ]).toStrictEqual([false, true, false]);
    });

    test('a typed rebuild cannot start a fixture operation', async () => {
        // Given - a local machine and its formerly accepted approval
        const drawn = fixtureFleet({ timer: clock() });
        const answer = await drawn.run(
            { name: 'machines.rebuild', inputs: { machine: 'development-linux' } },
            { kind: 'typed', name: 'development-linux' },
        );
        // Then - the fixture explains the same closure
        expect(answer).toStrictEqual({
            kind: 'refused',
            said: 'rebuild is not available yet: it needs identity-bound hypervisor ports',
        });
    });

    test('the hypervisor and this device answer in the shapes of hypervisor.show and devices.show, on every variant', () => {
        // Given - the drawn fixture and the engine-shaped one
        const [drawn, unserved] = [
            fixtureFleet({ timer: clock() }),
            fixtureFleet({ timer: clock(), variant: 'unserved' }),
        ];

        // When - each is read
        const [device, other] = [value(drawn.device), value(unserved.device)];

        // Then - a trusted copy with its version, and this device's fingerprint and channels, the same on both
        expect([value(drawn.hypervisor), value(unserved.hypervisor)]).toStrictEqual([
            { name: 'Tart', trust: 'trusted', version: '2.42.0' },
            { name: 'Tart', trust: 'trusted', version: '2.42.0' },
        ]);
        expect([
            device.fingerprint.slice(0, 7),
            device.fingerprint.length,
            device.channels.length > 0,
            other,
        ]).toStrictEqual(['SHA256:', 50, true, device]);
    });
});
