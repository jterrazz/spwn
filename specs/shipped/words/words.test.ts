import { fileURLToPath } from 'node:url';

import { channels } from '../../../packages/core/kernel/program/channels.ts';
import type { Channel } from '../../../packages/core/kernel/program/channels.ts';
import { said, wordsOf } from '../__setup__/words.ts';

const script = fileURLToPath(new URL('../__setup__/words.ts', import.meta.url));
const all = Object.keys(channels).filter((one): one is Channel => one in channels);

// value: what a shell holds after it evaluated the script's lines for a word, read back one variable a line.
function evaluated(word: string): { readonly exit: number; readonly held: readonly string[] } {
    const run = Bun.spawnSync(
        [
            '/bin/sh',
            '-c',
            `words=$("${process.execPath}" "${script}" ${word}) && eval "$words" && sh -c 'printf "%s\\n" "$SPWN_CHANNEL" "$SPWN_APP" "$SPWN_ID" "$SPWN_LEAF" "$TAURI_CONFIG"'`,
        ],
        { env: { PATH: '/usr/bin:/bin' } },
    );
    return {
        exit: run.exitCode ?? -1,
        held: run.stdout
            .toString()
            .split('\n')
            .filter((line) => line !== ''),
    };
}

describe('words', () => {
    test.each(all)("the native parts of %s are handed the table's words, exported", (channel) => {
        // Given - the channel's three words in the table
        const { app, id, leaf } = channels[channel];

        // When - a shell evaluates the script's lines for that channel
        const shell = evaluated(channel);

        // Then - each child of the shell holds them, and Tauri's bundle is named by them
        expect(shell).toStrictEqual({
            exit: 0,
            held: [
                channel,
                app,
                id,
                leaf,
                JSON.stringify({ identifier: id, mainBinaryName: leaf, productName: app }),
            ],
        });
    });

    test('a word of no channel, or none, hands no word and fails the build that asked', () => {
        // Given - a word of no channel, and none

        // When - a shell evaluates the script's lines for each
        const shells = ['beta', ''].map((word) => evaluated(word));

        // Then - each fails before a word is held
        expect(shells.map(({ exit }) => exit !== 0)).toStrictEqual([true, true]);
        expect(shells.map(({ held }) => held)).toStrictEqual([[], []]);
        expect(() => wordsOf(undefined)).toThrow('release or next');
    });

    test('a word that holds a quote is refused rather than said broken', () => {
        // Given - words of which one holds a quote

        // Then - they are refused
        expect(() => said({ SPWN_APP: "Spwn's" })).toThrow('holds a quote');
    });
});
