import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';

import { rebuilt } from '../../../contract/acts.ts';
import { storage } from '../../../extension.ts';
import { mac } from '../__setup__/homes.ts';

// value: the one line a free runs, each folder of the table a word of its own below the home.
const line = 'sh -c for folder; do rm -rf -- "$HOME/$folder"; done sh .cache';

const half =
    'Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n';

// value: This Mac, told what its disk holds and that the free it runs ends well.
function thisMac(): Machine {
    return newMachine(mac, storage())
        .answer(half, 0, 'df', '-Pk', '/')
        .answer('', 0, 'sh', '-c', 'for folder; do rm -rf -- "$HOME/$folder"; done', 'sh', ...rebuilt);
}

describe('free', () => {
    afterEach(settled);

    test('testAFreeRemovesTheFoldersItNamesAndMatchesNoPattern: each folder of the table handed as a word of its own below the home, and no pattern', async () => {
        // Given - the table of what a free empties, and a machine that answers nothing it was not told
        const dev = newMachine('dev', storage());

        // When - the machine is freed
        await dev.command('storage', 'free', '--on', 'dev', '--yes');

        // Then - the table names the home's cache alone, and the free ran that one line first
        expect(rebuilt).toStrictEqual(['.cache']);
        expect(dev.ran[0]).toBe(line);
    });

    test("on This Mac a yes alone empties nothing: the home's .cache is emptied only once its name is typed again", async () => {
        // Given - This Mac, whose .cache holds the caches of every program of its owner
        const yes = thisMac();
        const flagged = thisMac();
        const typed = thisMac();
        const other = thisMac();

        // When - it is freed with a yes, with the folder named and a yes, with the folder typed again, and with another
        const said = [
            await yes.command('storage', 'free', '--on', mac, '--yes'),
            await flagged.command('storage', 'free', '--on', mac, '--folder', '.cache', '--yes'),
            await typed.command(
                'storage',
                'free',
                '--on',
                mac,
                '--folder',
                '.cache',
                '--confirm',
                '.cache',
            ),
            await other.command('storage', 'free', '--on', mac, '--folder', '.npm', '--yes'),
        ];

        // Then - only the free whose folder was typed again ran, and the others say what they need
        expect(said.map(([exit]) => exit)).toStrictEqual([2, 2, 0, 2]);
        expect(said[0]?.[2]).toStartWith('storage.home-cache: ');
        expect(said[1]?.[2]).toStartWith('confirmation.word-needed: .cache: ');
        expect(said[2]?.[1]).toBe('{"machine":"This Mac","free":5120}\n');
        expect(said[3]?.[2]).toStartWith('storage.home-cache: ');
        expect([yes.ran, flagged.ran, typed.ran, other.ran]).toStrictEqual([
            [],
            [],
            [line, 'df -Pk /'],
            [],
        ]);
    });

    test('on another machine a free with the folder named asks its word too, and a yes alone frees it', async () => {
        // Given - a machine of the fleet, told what its disk holds and that the free ends well
        const answered = (): Machine =>
            newMachine('dev', storage())
                .answer(half, 0, 'df', '-Pk', '/')
                .answer('', 0, 'sh', '-c', 'for folder; do rm -rf -- "$HOME/$folder"; done', 'sh', ...rebuilt);
        const flagged = answered();
        const plain = answered();

        // When - it is freed with the folder named and a yes, and with a yes alone
        const named = await flagged.command('storage', 'free', '--on', 'dev', '--folder', '.cache', '--yes');
        const yes = await plain.command('storage', 'free', '--on', 'dev', '--yes');

        // Then - the first asks the word, the second frees
        expect(named[2]).toStartWith('confirmation.word-needed: .cache: ');
        expect(yes).toStrictEqual([0, '{"machine":"dev","free":5120}\n', '']);
        expect(plain.ran).toStrictEqual([line, 'df -Pk /']);
    });
});
