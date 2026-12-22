import { describe, expect, test } from 'vitest';

import type { Image } from '../../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { stateOf, systemOf } from '../images.tsx';

describe('images', () => {
    test('a missing system stays unknown even for a local image', () => {
        // Given - an image whose system the source does not say yet, and one that says it
        const unbuilt: Image = { name: 'webdev', size: 38, state: 'here', system: '', usedBy: [] };
        const built: Image = { ...unbuilt, system: 'Linux' };

        // Then - the words, and whether they are the system itself
        expect(systemOf(unbuilt)).toStrictEqual({ known: false, said: 'Unknown' });
        expect(systemOf(built)).toStrictEqual({ known: true, said: 'Linux' });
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

        // Then - its own words
        expect(stateOf(left)).toStrictEqual(['warn', 'Left by an interrupted build']);
    });
});
