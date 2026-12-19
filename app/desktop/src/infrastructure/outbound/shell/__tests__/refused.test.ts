import { describe, expect, test } from 'vitest';

import { freshenedOf, refusalOf } from '../refused.ts';

describe('refused', () => {
    test.each([
        [
            'words and fresh',
            { fresh: true, said: 'the memory holds another shape' },
            { fresh: true, said: 'the memory holds another shape' },
        ],
        [
            'words not fresh',
            { fresh: false, said: 'the home is not absolute' },
            { said: 'the home is not absolute' },
        ],
        ['fresh that is no switch', { fresh: 'true', said: 'w' }, { said: 'w' }],
        ['a code, which is never read', { code: 'memory.unopened', said: 'w' }, { said: 'w' }],
        ['words that say nothing', { fresh: true, said: '  ' }, undefined],
        ['no refusal', 'w', undefined],
    ] as const)('a refusal is read from what the process answers: %s', (_case, answered, read) => {
        // Given - what `window_refused` answered

        // Then - the refusal as the window reads it
        expect(refusalOf(answered)).toStrictEqual(read);
    });

    test('a fresh memory is read from what the process answers: the name the memory took, or why nothing moved', () => {
        // Given - a name answered, a refusal thrown in words, and one thrown in no words

        // Then - each as the window reads it
        expect([
            freshenedOf('memory.db.shape-7.20251206T101500Z.bak', undefined, 'Spwn'),
            freshenedOf(undefined, 'the engine holds its memory now, so nothing was moved', 'Spwn'),
            freshenedOf(undefined, new Error('closed'), 'Spwn'),
            freshenedOf(undefined, new Error('closed'), 'Spwn Next'),
        ]).toStrictEqual([
            { aside: 'memory.db.shape-7.20251206T101500Z.bak', state: 'aside' },
            { state: 'refused', why: 'the engine holds its memory now, so nothing was moved' },
            { state: 'refused', why: 'Spwn did not answer: it may be closing' },
            { state: 'refused', why: 'Spwn Next did not answer: it may be closing' },
        ]);
    });
});
