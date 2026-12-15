import { describe, expect, test } from 'vitest';

import { libraryOf } from '../../../../../outbound/fixture/world.ts';
import { forOf } from '../files.tsx';

describe('files', () => {
    test('the For column says the sentence where the name is only the file or the id, the name otherwise', () => {
        // Given - the demo's first entry, and the same entry named as its id
        const entry = libraryOf('drawn')[0];
        if (entry === undefined) {
            throw new Error('the demo Library is empty');
        }
        const byId = { ...entry, name: entry.id };

        // Then - the sentence for the id, the name for the named one
        expect(forOf(byId)).toBe(entry.sentence);
        expect(forOf(entry)).toBe(entry.name);
    });
});
