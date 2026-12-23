import { describe, expect, test } from 'vitest';

import type { Device, Machine } from '../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../application/fleet/read.ts';
import { NB } from '../../../../../application/fleet/said.ts';
import { fleetOf, once } from '../../pages/machine/__tests__/fixture.tsx';
import { givenOf } from '../given.ts';

const [MAC] = once(fleetOf().devices);

function machine(id: string, more: Partial<Machine>): Machine {
    const one = Array.isArray(MAC?.machines) ? (MAC.machines as readonly Machine[])[0] : undefined;
    if (one === undefined) {
        throw new Error('the fixture holds a machine');
    }
    return { ...one, id, life: 'kept', memory: 8, name: id, power: 'running', ...more };
}

function mac(machines: readonly Machine[], more: Partial<Device> = {}): Device {
    if (MAC === undefined) {
        throw new Error('the fixture holds a Mac');
    }
    return { ...MAC, kept: UNSERVED, machines, memory: 32, ...more };
}

describe('givenOf', () => {
    test('counts the machines that run, the throwaways last, and not those that are off', () => {
        // Given - a throwaway listed first, a machine and one that is off
        const device = mac([
            machine('try', { life: 'temporary', memory: 4 }),
            machine('dev', { memory: 8 }),
            machine('books', { memory: 16, power: 'stopped' }),
        ]);

        // Then - each its part of the Mac, and their sum
        expect(givenOf(device, [])).toMatchObject({
            parts: [
                { name: 'dev', share: 0.25 },
                { name: 'try', share: 0.125 },
            ],
            said: `12${NB}GB given of 32${NB}GB`,
            total: 12,
        });
    });

    test('fills the bar and no more when the machines were given more than the Mac has', () => {
        // Given - 48 GB given on a Mac of 32
        const device = mac([machine('dev', { memory: 32 }), machine('charts', { memory: 16 })]);
        const given = givenOf(device, []);

        // Then - the parts share the whole bar, and the sum is still the true one
        expect(given?.parts.map((one) => one.share)).toStrictEqual([32 / 48, 16 / 48]);
        expect(given?.total).toBe(48);
    });

    test('says no sum while the memory of a running machine is unread', () => {
        // Given - one machine read and one not yet
        const device = mac([machine('dev', {}), machine('new', { memory: UNSERVED })]);

        // Then - the part known is drawn, and the sum is not to be said
        expect(givenOf(device, [])).toMatchObject({ parts: [{ name: 'dev' }] });
        expect(givenOf(device, [])).not.toHaveProperty('said');
        expect(givenOf(mac([], { memory: UNSERVED }), [])).toBeUndefined();
    });
});
