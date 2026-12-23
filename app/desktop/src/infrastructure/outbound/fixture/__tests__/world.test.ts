import { describe, expect, test } from 'vitest';

import { isOlder, isUnserved, servedOf } from '../../../../application/fleet/read.ts';
import type { Read } from '../../../../application/fleet/read.ts';
import { fixtureFleet } from '../fleet.ts';
import { clock, itemAt, machinesOf, value } from './bench.ts';

// value: each machine the fleet serves, with its life.
const lives = (fleet: ReturnType<typeof fixtureFleet>): readonly (readonly [string, unknown])[] =>
    value(fleet.devices).flatMap((device) =>
        (servedOf(device.machines) ?? []).map((one) => [one.id, servedOf(one.life)] as const),
    );

describe('world', () => {
    test('no page of the demo is served what no engine will say', () => {
        // Given - the fixture as the pages of the demo read it
        const fleet = fixtureFleet({ timer: clock() });

        // When - its extensions, its machines and its Library are read
        const extensions = value(fleet.extensions);
        const devices = value(fleet.devices);
        const machines = machinesOf(devices);
        const library = value(fleet.library);

        // Then - no level, no user, no room kept for macOS, no guardrail and no licence
        expect(extensions.every((one) => isUnserved(one.levels))).toBe(true);
        expect([...devices, ...machines].every((one) => isUnserved(one.user))).toBe(true);
        expect(devices.every((one) => isUnserved(one.kept))).toBe(true);
        expect(library.every((one) => isUnserved(one.guardrails) && isUnserved(one.licence))).toBe(
            true,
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
