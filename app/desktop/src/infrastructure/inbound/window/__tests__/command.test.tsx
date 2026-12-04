import { component } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Command, endOf } from '../command.tsx';
import { commanded } from '../commanded.ts';

describe('command', () => {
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

    test('the sheet of a command says its machine, what the command wrote and how it ended', async () => {
        // Given - a command run on dev that wrote a line and ended with 3, then one ended past its time
        const ran = {
            cut: false,
            ended: false,
            exit: 3,
            output: 'Linux aarch64\n',
            said: 'warned\n',
            state: 'ran',
        } as const;

        // When - the sheet is drawn
        const result = await component.render(
            createElement(Command, {
                command: { machine: 'dev', ran, running: false, typed: 'uname -sm' },
                run: () => undefined,
            }),
        );

        // Then - it says the machine, what was written, the exit, and Run is offered with the command kept
        expect(result.html.text).toContain('On dev, as its user.');
        expect(result.html.text).toContain('Linux aarch64\nwarned\n');
        expect(result.html.text).toContain('Exited with 3.');
        expect(result.html.text).toContain('value="uname -sm"');
    });

    test('a command ended past its time, or refused before it ran, says so in the sheet', () => {
        // Given - a command ended after two minutes, one cut, and one refused

        // When - how each ended is said
        const said = [
            endOf({ cut: false, ended: true, output: '', said: '', state: 'ran' }),
            endOf({ cut: true, ended: false, exit: 0, output: '', said: '', state: 'ran' }),
            endOf({ state: 'refused', why: 'dev is not running' }),
        ];

        // Then - each in the window's words
        expect(said).toStrictEqual([
            'Ended after two minutes, still running.',
            'Exited with 0. Its output is cut at one mebibyte.',
            'dev is not running',
        ]);
    });
});
