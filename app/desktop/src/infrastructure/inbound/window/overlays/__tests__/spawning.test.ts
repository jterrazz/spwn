import { describe, expect, test } from 'vitest';

import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { nothingOf } from '../spawn.tsx';
import type { Spawn } from '../spawning.ts';
import {
    fitOf,
    freshName,
    normalName,
    planOf,
    spawnable,
    spawnCall,
    weighed,
} from '../spawning.ts';
import { aroundIn, fleetOf } from './world.ts';

const { view } = aroundIn(fleetOf());

function entryOf(id: string): LibraryEntry {
    const found = spawnable(view).find((one) => one.id === id);
    if (found === undefined) {
        throw new Error(`no Machinefile ${id}`);
    }
    return found;
}

const BASE: Spawn = {
    count: 1,
    device: 'mac-mini',
    going: false,
    machinefile: 'webdev',
    name: '',
    who: 'you',
};

describe('spawning', () => {
    test('the files a device follows are not offered to spawn', () => {
        // Given - the fleet of the demo
        // Then - no Machinefile a device itself follows is listed
        expect(spawnable(view).map((one) => one.id)).not.toContain('host');
    });

    test('a name is proposed past every machine that has it', () => {
        // Given - development-linux exists, so does no development-1
        const entry = entryOf('webdev');

        // Then - the proposal is the first number free
        expect(freshName(view, entry)).toMatch(/-1$/u);
    });

    test('a name typed keeps lowercase letters, digits and single dashes', () => {
        // Given - the fleet of the demo
        // Then - it holds
        expect(normalName('My  Bench__2')).toBe('my-bench-2');
        expect(normalName('-x')).toBe('x');
    });

    test('a name that exists is refused and the next free one is proposed', () => {
        // Given - the fleet of the demo
        // When - the owner types a name a machine already has
        const weighs = weighed(view, entryOf('webdev'), { ...BASE, name: 'development-linux' });

        // Then - the spawn is closed, and the alternative is free
        expect(weighs.bad).toBe(true);
        expect(weighs.taken).toBe('development-linux');
        expect(weighs.alternative).toBe('development-linux-2');
    });

    test('three machines are named in a row from the one typed', () => {
        // Given - the fleet of the demo
        const weighs = weighed(view, entryOf('webdev'), { ...BASE, count: 3, name: 'web-4' });
        // Then - it holds
        expect(weighs.names).toStrictEqual(['web-4', 'web-5', 'web-6']);
    });

    test('what does not fit on the device is refused, and a name ending with a dash too', () => {
        // Given - the fleet of the demo
        // Then - it holds
        expect(
            weighed(view, entryOf('webdev'), { ...BASE, count: 3, device: 'macbook-pro' }).over,
        ).toBe(true);
        expect(weighed(view, entryOf('webdev'), { ...BASE, name: 'web-' }).bad).toBe(true);
    });

    test('a spawn is one call, its machines counted', () => {
        // Given - the fleet of the demo
        // Then - it holds
        expect(
            spawnCall(view, entryOf('webdev'), { ...BASE, count: 2, name: 'web-7' }),
        ).toStrictEqual({
            inputs: {
                count: '2',
                machinefile: 'software-developer',
                name: 'web-7',
                names: ['web-7', 'web-8'],
                on: 'mac-mini',
            },
            name: 'machines.create',
        });
    });

    test('a Machinefile fits the roomiest device that answers', () => {
        // Given - the fleet of the demo
        // Then - it holds
        expect(fitOf(view, entryOf('webdev'))).toStrictEqual({ device: 'macbook-pro', fits: true });
    });

    test('the plan says a dash for what the Library does not serve', () => {
        // Given - the Library as the engine serves it
        const served = aroundIn(fleetOf('unserved')).view;
        const entry = spawnable(served)[0];

        // Then - no figure is guessed
        expect(
            entry === undefined ? [] : planOf(entry, 'Mac mini', 1).map((line) => line.title),
        ).toStrictEqual(['Creates a machine, —, on Mac mini', 'Installs —', 'Checks start']);
    });

    test('a spawn with nothing to spawn from says why in words', () => {
        // Given - a view with no Library read, then one whose devices do not answer
        const { view } = aroundIn(fleetOf());

        // Then - each says its reason
        expect(nothingOf({ ...view, library: [] })).toContain('The Library is not read yet');
        expect(nothingOf({ ...view, devices: [] })).toBe(
            'No device answers, so there is nowhere to spawn a machine.',
        );
    });
});
