import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';

import { rebuilt } from '../../../contract/acts.ts';
import { free } from '../../../contract/storage.ts';
import { storage } from '../../../extension.ts';
import { caches } from '../../../internal/domain/disk.ts';
import { mac } from '../__setup__/homes.ts';

const listed = caches.map((cache) => cache.folder);

// value: the one line a free runs, each folder of the table a word of its own below the home.
const line = `sh -c for folder; do rm -rf -- "$HOME/$folder"; done sh ${listed.join(' ')} .cache`;

// value: the one line a free runs on This Mac: the home's `.cache` alone, the one folder its owner typed.
const macLine = 'sh -c for folder; do rm -rf -- "$HOME/$folder"; done sh .cache';

const half =
    'Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n';

// value: a machine of that name, told what its disk holds and that the free it runs ends well.
function answered(name: string): Machine {
    return newMachine(name, storage())
        .answer('Linux\n', 0, 'uname', '-s')
        .answer(half, 0, 'df', '-Pk', '/')
        .answer(
            '',
            0,
            'sh',
            '-c',
            'for folder; do rm -rf -- "$HOME/$folder"; done',
            'sh',
            ...(name === mac ? ['.cache'] : rebuilt),
        );
}

// value: what a command answered, its exit and the start of what it refused, and what its machine ran.
function told(said: readonly [number, string, string], machine: Machine): unknown {
    const [exit, answer, refused] = said;
    return { answer, exit, ran: machine.ran, refused: refused.split(':')[0] ?? '' };
}

describe('free', () => {
    afterEach(settled);

    test('testAFreeRemovesTheFoldersItNamesAndMatchesNoPattern: each folder of the table handed as a word of its own below the home, and no pattern', async () => {
        // Given - the table of what a free empties, and a machine that answers nothing it was not told
        const dev = newMachine('dev', storage());

        // When - the machine is freed
        await dev.command('storage', 'free', '--on', 'dev', '--yes');

        // Then - the table names the caches the page lists and the home's cache, and the free ran that one line first
        expect(rebuilt).toStrictEqual([
            'Library/Developer/Xcode/DerivedData',
            '.npm/_cacache',
            '.cache',
        ]);
        expect(dev.ran[0]).toBe(line);
    });

    test('a free removes what the page lists: every cache the read sizes is a folder of the table a free empties', () => {
        // Given - the caches the read sizes and the page lists as what can be rebuilt (plan amendment 158 (S3))
        const sized = listed;

        // Then - each is a folder a free empties
        expect(sized.filter((folder) => !rebuilt.includes(folder))).toStrictEqual([]);
    });

    test("on This Mac a yes alone empties nothing: the home's .cache is emptied only once the owner types its name", async () => {
        // Given - This Mac, whose .cache holds the caches of every program of its owner
        const asked = [
            ['--yes'],
            ['--folder', '.cache'],
            ['--folder', '.cache', '--yes'],
            ['--folder', '.npm', '--yes'],
        ];

        // When - it is freed with a yes, with the folder typed and no yes, with both, and with another folder typed
        const said: unknown[] = [];
        for (const words of asked) {
            const mine = answered(mac);
            said.push(told(await mine.command('storage', 'free', '--on', mac, ...words), mine));
        }

        // Then - only the free whose folder was typed and confirmed ran, on that folder alone; the others say their need
        const freed = {
            answer: '{"machine":"This Mac","free":5120}\n',
            exit: 0,
            ran: [macLine, 'uname -s', 'df -Pk /'],
            refused: '',
        };
        const refused = { answer: '', exit: 2, ran: [], refused: 'storage.home-cache' };
        expect(said).toStrictEqual([
            refused,
            { answer: '', exit: 2, ran: [], refused: 'confirmation.needed' },
            freed,
            refused,
        ]);
    });

    test('on another machine a yes frees it, with the folder typed or not, and another folder is refused', async () => {
        // Given - a machine of the fleet, told what its disk holds and that the free ends well
        const asked = [['--yes'], ['--folder', '.cache', '--yes'], ['--folder', '.npm', '--yes']];

        // When - it is freed with a yes alone, with the folder typed, and with another folder typed
        const said: unknown[] = [];
        for (const words of asked) {
            const dev = answered('dev');
            said.push(told(await dev.command('storage', 'free', '--on', 'dev', ...words), dev));
        }

        // Then - the first two free, the third runs nothing
        const freed = {
            answer: '{"machine":"dev","free":5120}\n',
            exit: 0,
            ran: [line, 'uname -s', 'df -Pk /'],
            refused: '',
        };
        expect(said).toStrictEqual([
            freed,
            freed,
            { answer: '', exit: 2, ran: [], refused: 'storage.home-cache' },
        ]);
    });

    test('a paired Mac never names the folder a free empties: a free that types one names a path of the Mac that answers', () => {
        // Given - the declaration of a free, and the folders a free may be asked with
        const typed = ['.cache', '.npm', ''];

        // Then - a typed folder is a path of the Mac that answers, and a free that types none is not
        expect(typed.map((folder) => free.here({ folder }))).toStrictEqual([true, true, false]);
    });
});
