import { describe, expect, test } from 'vitest';

import { commanded } from '../commanded.ts';

describe('commanded', () => {
    test.each([
        ['uname -a', ['uname', '-a']],
        ['  ls   -la  /tmp ', ['ls', '-la', '/tmp']],
        [`echo 'a b' "c d" e\\ f`, ['echo', 'a b', 'c d', 'e f']],
        ['echo $HOME; rm -rf / && `id` *', ['echo', '$HOME;', 'rm', '-rf', '/', '&&', '`id`', '*']],
        [`printf ''`, ['printf', '']],
    ])(
        'a command typed is cut into its words as a terminal cuts them, nothing expanded: %s',
        (typed, words) => {
            // Given - a command typed in the sheet

            // When - it is cut into its words
            const cut = commanded(typed);

            // Then - each word is whole, and no letter is read as a shell would read it
            expect(cut).toStrictEqual({ state: 'words', words });
        },
    );

    test.each([
        ['', 'Type a command to run.'],
        ['   ', 'Type a command to run.'],
        [`echo 'open`, 'A quote is left open: close it, then run the command.'],
        ['echo \\', 'A quote is left open: close it, then run the command.'],
    ])(
        'a command of no word, or with a quote left open, is refused before it runs: %j',
        (typed, why) => {
            // Given - a command that cannot be cut

            // When - it is cut
            const cut = commanded(typed);

            // Then - it is refused, saying why
            expect(cut).toStrictEqual({ state: 'refused', why });
        },
    );
});
