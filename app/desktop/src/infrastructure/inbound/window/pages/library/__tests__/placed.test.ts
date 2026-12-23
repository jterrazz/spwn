import { describe, expect, test } from 'vitest';

import { NB } from '../../../../../../application/fleet/said.ts';
import { FIXED_NOW, fresh, instantsAt } from '../../../../../outbound/fixture/state.ts';
import { devicesOf, libraryOf } from '../../../../../outbound/fixture/world.ts';
import { declaredOf } from '../declared.ts';
import { fitOf, followersOf, kindOf, specOf } from '../placed.ts';
import { planOf, yamlOf } from '../planned.ts';

const LIBRARY = libraryOf('drawn');
// value: the devices of the demo as an engine that says what macOS keeps for itself would give them: no engine does yet.
const DEVICES = devicesOf(fresh(false), 'drawn', instantsAt(FIXED_NOW)).map((one) => ({
    ...one,
    kept: one.id === 'macbook-pro' ? 11 : 9,
}));
const entry = (id: string) => {
    const found = LIBRARY.find((one) => one.id === id);
    if (found === undefined) {
        throw new Error(`no ${id}`);
    }
    return found;
};

describe('placed', () => {
    test('fits on the device that answers with the most room, and says what it needs when none has it', () => {
        // Given - a job of 16 GB, then the same job asking 64 GB
        const fits = fitOf(entry('webdev'), DEVICES, [], 'machine');
        const big = fitOf({ ...entry('webdev'), memory: 64 }, DEVICES, [], 'machine');

        // Then - the MacBook Pro has 21 GB free, the most of the two that answer
        expect(fits.kind === 'fits' ? fits.on.name : fits.kind).toBe('MacBook Pro');
        expect(big).toStrictEqual({ kind: 'needs', said: `Needs 64${NB}GB, 21${NB}GB free` });
    });

    test('a field the source serves not leaves the fit, the plan, the checks and the YAML unmeasured', () => {
        // Given - the engine-shaped Library
        const served = libraryOf('unserved').find((one) => one.id === 'webdev');
        if (served === undefined) {
            throw new Error('no webdev');
        }

        // Then - nothing is drawn from a guess
        expect(fitOf(served, DEVICES, [], 'machine')).toStrictEqual({ kind: 'unmeasured' });
        expect(declaredOf(served, 'machine', 'fixture')).toBeUndefined();
        expect(specOf(served, 'machine')).toBeUndefined();
        expect(yamlOf(served, 'machine', 'fixture')).toBeUndefined();
    });

    test('on the engine source, the base and device settings no engine call serves leave the checks unmeasured', () => {
        // Given - a Machinefile whose every field is served, read from the engine
        const served = entry('webdev');
        const device = DEVICES.find((one) => one.id === 'mac-mini');

        // Then - the settings, the plan and the YAML draw a dash, never the page's table of @spwn/base
        expect(declaredOf(served, 'machine', 'fixture')).toHaveLength(16);
        expect(declaredOf(served, 'machine', 'engine')).toBeUndefined();
        expect(declaredOf(entry('host'), 'device', 'engine')).toBeUndefined();
        expect(
            device === undefined ? 'no device' : planOf(served, device, 'engine'),
        ).toBeUndefined();
        expect(yamlOf(served, 'machine', 'engine')).toBeUndefined();
    });

    test('its followers are the devices that follow it, then the machines', () => {
        // Given - the devices' own Machinefile and a job
        const host = followersOf('host', DEVICES).map((one) => one.machine?.id ?? one.device.id);
        const bench = followersOf('bench', DEVICES).map((one) => one.machine?.id ?? one.device.id);

        // Then - three devices follow theirs; two benches follow theirs; a device's own is said so
        expect(host).toStrictEqual(['mac-mini', 'macbook-pro', 'mac-mini-old']);
        expect(bench).toStrictEqual(['tmp-bench9', 'tmp-desktop7-build']);
        expect([kindOf('host', DEVICES), kindOf('bench', DEVICES)]).toStrictEqual([
            'device',
            'machine',
        ]);
    });
});
