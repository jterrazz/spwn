import { describe, expect, test } from 'vitest';

import type { Image } from '../../../../../../application/fleet/model.ts';
import { libraryOf } from '../../../../../outbound/fixture/world.ts';
import { forOf } from '../files.tsx';
import { systemOf } from '../images.tsx';

const ENTRY = libraryOf('drawn')[0];

describe('listed', () => {
    test('the For column says the sentence where the name is only the file or the id, the name otherwise', () => {
        // Given - an entry named as its id, and the same entry with a name of its own
        if (ENTRY === undefined) {
            throw new Error('the demo Library is empty');
        }
        const byId = { ...ENTRY, name: ENTRY.id };

        // Then - the sentence for the id, the name for the named one
        expect(forOf(byId)).toBe(ENTRY.sentence);
        expect(forOf(ENTRY)).toBe(ENTRY.name);
    });

    test('an image not built yet says its system is known once built, a built one says its system', () => {
        // Given - an image whose system the source does not say yet, and one that says it
        const unbuilt: Image = { name: 'webdev', size: 38, state: 'here', system: '', usedBy: [] };
        const built: Image = { ...unbuilt, system: 'Linux' };

        // Then - the words, and whether they are the system itself
        expect(systemOf(unbuilt)).toStrictEqual({ known: false, said: 'Known once built' });
        expect(systemOf(built)).toStrictEqual({ known: true, said: 'Linux' });
    });
});
