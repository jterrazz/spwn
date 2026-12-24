import { execFileSync } from 'node:child_process';

import { pasted } from '../pasted.ts';

describe('pasted', () => {
    test.each(['dev', 'This Mac', "the owner's $HOME `id`", '~/x', '', '@spwn/zsh'])(
        'a shell reads the word back whole: %j',
        (word) => {
            // Given - the word as a command of Spwn writes it
            const read = execFileSync('/bin/sh', ['-c', `printf %s ${pasted(word)}`]).toString();

            // Then - one word, as it was
            expect(read).toBe(word);
        },
    );

    test('a plain word is written as it is', () => {
        // Given - a name with nothing a shell reads
        // Then - no quotes
        expect([pasted('dev'), pasted('This Mac')]).toStrictEqual(['dev', "'This Mac'"]);
    });
});
