import { describe, expect, test } from 'vitest';

import type { Image } from '../../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { stateOf } from '../state.ts';
import { systemOf } from '../systems.ts';

describe('state', () => {
    test('a missing system stays unknown even for a local image', () => {
        // Given - an image whose system the source does not say yet, and one that says it
        const unbuilt: Image = { name: 'webdev', size: 38, state: 'here', system: '', usedBy: [] };
        const built: Image = { ...unbuilt, system: 'darwin' };

        // Then - the words, and whether they are the system itself
        expect(systemOf(unbuilt)).toStrictEqual({ known: false, said: 'Unknown' });
        expect(systemOf(built)).toStrictEqual({ known: true, said: 'macOS' });
    });

    test.each([[UNSERVED], [[]], [['dev']]])('a doubt is never green, used by %j', (usedBy) => {
        // Given - an image on this Mac that Spwn may not have made
        const image: Image = {
            name: 'macos',
            size: UNSERVED,
            state: 'here',
            system: 'darwin',
            unproved: true,
            usedBy,
        };

        // Then - it is said beside the state, in amber
        expect(stateOf(image)).toStrictEqual(['warn', 'On this device, not proved']);
        expect(stateOf({ ...image, state: 'older' })).toStrictEqual(['warn', 'Out of date']);
    });

    test('the guest an interrupted build left is said as that, never as an image on this device', () => {
        // Given - a leftover as the engine lists it
        const left: Image = {
            name: 'build-dev',
            size: UNSERVED,
            state: 'interrupted',
            system: '',
            usedBy: UNSERVED,
        };

        const dev: Image = { ...left, name: 'dev', state: 'here', system: 'linux' };

        // Then - its own words, and the system of its image or none
        expect(stateOf(left)).toStrictEqual(['warn', 'Unfinished build']);
        expect(systemOf(left)).toStrictEqual({ known: false, said: '' });
        expect(systemOf(left, [dev])).toStrictEqual({ known: true, said: 'Linux' });
    });
});
