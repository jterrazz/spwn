import { describe, expect, test } from 'vitest';

import type { Image } from '../../../../../../application/fleet/model.ts';
import { systemOf } from '../images.tsx';

describe('images', () => {
    test('an image not built yet says its system is known once built, a built one says its system', () => {
        // Given - an image whose system the source does not say yet, and one that says it
        const unbuilt: Image = { name: 'webdev', size: 38, state: 'here', system: '', usedBy: [] };
        const built: Image = { ...unbuilt, system: 'Linux' };

        // Then - the words, and whether they are the system itself
        expect(systemOf(unbuilt)).toStrictEqual({ known: false, said: 'Known once built' });
        expect(systemOf(built)).toStrictEqual({ known: true, said: 'Linux' });
    });
});
