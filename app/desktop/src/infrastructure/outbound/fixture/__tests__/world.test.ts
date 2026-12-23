import { describe, expect, test } from 'vitest';

import { resolveLevel } from '../../../../application/fleet/levels.ts';
import { isOlder, isUnserved, servedOf } from '../../../../application/fleet/read.ts';
import type { Read } from '../../../../application/fleet/read.ts';
import { fixtureFleet } from '../fleet.ts';
import { clock, fieldsOf, itemAt, value } from './bench.ts';
import DEMO from './demo.json' with { type: 'json' };

// value: each machine the fleet serves, with its life.
const lives = (fleet: ReturnType<typeof fixtureFleet>): readonly (readonly [string, unknown])[] =>
    value(fleet.devices).flatMap((device) =>
        (servedOf(device.machines) ?? []).map((one) => [one.id, servedOf(one.life)] as const),
    );

describe('world', () => {
    test("each extension resolves on each machine as the demo's resolve() does", () => {
        // Given - the fixture's extensions, and every device and machine
        const fleet = fixtureFleet({ timer: clock() });
        const extensions = value(fleet.extensions);
        const places = value(fleet.devices).flatMap((d) => [
            { device: d.id, id: d.id, isDevice: true },
            ...(servedOf(d.machines) ?? []).map((m) => ({
                device: d.id,
                id: m.id,
                isDevice: false,
            })),
        ]);

        // When - every extension is resolved on every place
        const resolved = extensions.map((extension) => {
            const levels = servedOf(extension.levels);
            return places.map((place) => {
                const one =
                    levels === undefined
                        ? undefined
                        : resolveLevel(levels, place, servedOf(extension.deviceOnly) ?? false);
                return one === undefined
                    ? null
                    : {
                          from: one.from === 'device' ? 'host' : one.from,
                          v: one.value,
                          w: one.winner,
                      };
            });
        });

        // Then - value, origin and winner agree
        expect(resolved).toStrictEqual(
            extensions.map((extension) =>
                places.map((place) => {
                    const expected = fieldsOf(fieldsOf(DEMO.resolve)[extension.id])[place.id];
                    const raw = fieldsOf(expected);
                    return expected === null || expected === undefined
                        ? null
                        : { from: raw.from, v: raw.v, w: raw.w };
                }),
            ),
        );
    });

    test('the engine-shaped variant keeps what machines.watch and machines.show serve', () => {
        // Given - the variant `unserved`
        const fleet = fixtureFleet({ timer: clock(), variant: 'unserved' });

        // When - its devices are read
        const local = itemAt(value(fleet.devices), 0);
        const machine = itemAt(servedOf(local.machines) ?? [], 0);

        // Then - the facts the engine serves stay
        expect([
            local.name,
            local.local,
            machine.id,
            machine.power,
            machine.memory,
            machine.cpus,
            machine.disk,
        ]).toStrictEqual(['Mac mini', true, 'development-linux', 'running', 16, 8, 120]);
    });

    test('the engine-shaped variant tells a machine temporary or kept, as machines.watch does', () => {
        // Given - both variants
        const drawn = fixtureFleet({ timer: clock(), variant: 'drawn' });
        const shaped = fixtureFleet({ timer: clock(), variant: 'unserved' });

        // When - each machine's life is read
        // Then - on each machine the engine serves, temporary stays and every other life is kept
        const served = new Set(lives(shaped).map(([id]) => id));
        expect(lives(shaped)).toStrictEqual(
            lives(drawn)
                .filter(([id]) => served.has(id))
                .map(([id, life]) => [id, life === 'temporary' ? life : 'kept']),
        );
        expect(served.size).toBeGreaterThan(0);
    });

    test('the engine-shaped variant reads unserved every field no engine call serves', () => {
        // Given - the variant `unserved`
        const fleet = fixtureFleet({ timer: clock(), variant: 'unserved' });

        // When - its devices are read
        const [local, remote] = [itemAt(value(fleet.devices), 0), itemAt(value(fleet.devices), 1)];
        const machine = itemAt(servedOf(local.machines) ?? [], 0);
        const fields = [
            local.model,
            local.kept,
            local.version,
            local.cpu,
            machine.agent,
            machine.cpu,
            machine.colour,
            machine.machinefile,
            remote.machines,
            remote.reach,
        ];

        // Then - each is unserved
        expect(fields.map((field) => isUnserved(field))).toStrictEqual(fields.map(() => true));
    });

    test('the engine-shaped variant reads unserved every read no engine call serves', () => {
        // Given - the variant `unserved`
        const fleet = fixtureFleet({ timer: clock(), variant: 'unserved' });

        // When - its reads are read
        const reads = [
            value(fleet.journal),
            value(fleet.machinefile('development-linux')).checks,
            ...value(fleet.extensions).map((one) => one.levels),
            ...value(fleet.library).flatMap((one) => [one.tags, one.proof]),
        ];

        // Then - each is unserved
        expect(reads.map((read) => isUnserved(read))).toStrictEqual(reads.map(() => true));
    });

    test('the engine-shaped variant is older than the calls of the checks, the rules and the activity', () => {
        // Given - the variant `unserved`
        const fleet = fixtureFleet({ timer: clock(), variant: 'unserved' });
        const older: boolean[] = [];
        const note = (read: Read<unknown>): void => {
            older.push(isOlder(read));
        };

        // When - each is read
        fleet.health(note);
        fleet.rules(note);
        fleet.usage('development-linux', 'cpu', '1h')(note);

        // Then - each says so
        expect(older).toStrictEqual([true, true, true]);
    });
});
