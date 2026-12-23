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

// value: the names on the bar, in its order, of machines by the colour each was given: those of `k6` are off.
function order(colours: readonly string[]) {
    const machines = colours.map((colour, at) => {
        const power = colour === 'k6' ? 'stopped' : 'running';
        return machine(`${colour}${String(at)}`, { colour: `--${colour}`, power });
    });
    return givenOf(mac(machines), [])?.parts.map((one) => one.name);
}

describe('given', () => {
    test('counts the machines that run, the throwaways last, and not those that are off', () => {
        // Given - a throwaway listed first, a machine and one that is off
        const device = mac([
            machine('try', { life: 'temporary', memory: 4 }),
            machine('dev', { memory: 8 }),
            machine('books', { memory: 16, power: 'stopped' }),
        ]);

        // Then - each its part of the Mac, and their sum in words
        expect(givenOf(device, [])).toMatchObject({
            parts: [
                { name: 'dev', share: 0.25 },
                { name: 'try', share: 0.125 },
            ],
            sum: { figure: '12', unit: `GB given of 32${NB}GB` },
        });
    });

    test('fills the bar and no more when the machines were given more than the Mac has', () => {
        // Given - 48 GB given on a Mac of 32
        const dev = machine('dev', { memory: 32 });
        const given = givenOf(mac([dev, machine('charts', { memory: 16 })]), []);

        // Then - the parts share the whole bar, and the sum is still the true one
        expect(given?.parts.map((one) => one.share)).toStrictEqual([32 / 48, 16 / 48]);
        expect(given).toMatchObject({ over: true, sum: { figure: '48' } });
        expect(givenOf(mac([dev]), [])).not.toHaveProperty('over');
    });

    test('says no more than the Mac has where both figures read the same', () => {
        // Given - 64.04 GB given on a Mac of 64, then 64.1
        const [same, more] = [64.04, 64.1].map((memory) =>
            givenOf(mac([machine('dev', { memory })], { memory: 64 }), []),
        );

        // Then - only what reads as more is said to be more
        expect(same).toMatchObject({ sum: { figure: '64', unit: `GB given of 64${NB}GB` } });
        expect(same).not.toHaveProperty('over');
        expect(more).toMatchObject({ over: true, sum: { figure: '64.1' } });
    });

    test('says no sum while the memory of a running machine is unread', () => {
        // Given - one machine read and one not yet
        const device = mac([machine('dev', {}), machine('new', { memory: UNSERVED })]);

        // Then - the part known is drawn, and the sum is not to be said
        expect(givenOf(device, [])).toMatchObject({ parts: [{ name: 'dev' }] });
        expect(givenOf(device, [])).not.toHaveProperty('sum');
        expect(givenOf(mac([], { memory: UNSERVED }), [])).toBeUndefined();
    });

    test('moves the segment and never the colour where a machine that is off leaves two alike side by side', () => {
        // Given - machines by the colour each was given, the one between two alike off
        const still = order(['k1', 'k6', 'k2', 'k1']);

        // Then - nothing moves without need, a later one goes between two alike, or the second goes back between others
        expect(still).toStrictEqual(['k10', 'k22', 'k13']);
        expect(order(['k1', 'k6', 'k1', 'k2'])).toStrictEqual(['k10', 'k23', 'k12']);
        expect(order(['k1', 'k2', 'k3', 'k6', 'k3'])).toStrictEqual(['k10', 'k34', 'k21', 'k32']);
        expect(order(['k1', 'k6', 'k1'])).toStrictEqual(['k10', 'k12']);
    });
});
