import { describe, expect, test } from 'vitest';

import { wordSent } from '../tauri.ts';

describe('tauri', () => {
    test('a word goes to the process with the name shown beside the name typed and the id', () => {
        // Given - this Mac, shown and typed as Mac Mini
        const word = {
            planned: true,
            seen: 'a1',
            shown: 'Mac Mini',
            target: 'This Mac',
            typed: 'Mac Mini',
        } as const;

        // Then - each part goes as it is, for the process to compare
        expect(wordSent(word)).toStrictEqual({ ...word, confirmed: false });
    });

    test('a part the owner did not give goes as null', () => {
        // Given - a plain yes, then no word at all
        const absent = { planned: false, seen: null, shown: null, target: null, typed: null };

        // Then - nothing is made up
        expect(wordSent({ confirmed: true })).toStrictEqual({ ...absent, confirmed: true });
        expect(wordSent({})).toStrictEqual({ ...absent, confirmed: false });
    });
});
