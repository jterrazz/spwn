import { describe, expect, test } from 'vitest';

import { macOf } from '../macos.ts';

describe('macos', () => {
    test('this Mac is read from the chip and the bytes free, as window_mac names them', () => {
        // Given - the process answers an Apple silicon Mac, then an Intel Mac with a full disk
        const answers = [
            { arm64: true, free: 182_000_000_000 },
            { arm64: false, free: 0 },
        ];

        // Then - each is read as the process said it
        expect(answers.map((said) => macOf(said))).toStrictEqual([
            { chip: 'apple', free: 182_000_000_000 },
            { chip: 'other', free: 0 },
        ]);
    });

    test('an answer the shell cannot read is no Mac read', () => {
        // Given - a field renamed, a free count below zero, a free count in words, and no answer
        const answers = [
            { apple: true, free: 1 },
            { arm64: true, free: -1 },
            { arm64: true, free: '182' },
            undefined,
        ];

        // Then - none is read, so the Guide says Not read
        expect(answers.map((said) => macOf(said))).toStrictEqual([
            undefined,
            undefined,
            undefined,
            undefined,
        ]);
    });
});
