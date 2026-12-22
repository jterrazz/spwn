import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';

import { rebuilt } from '../../../contract/acts.ts';
import { free } from '../../../contract/storage.ts';
import { storage } from '../../../extension.ts';
import { clearing, looking } from '../../../internal/domain/clearing.ts';
import { caches } from '../../../internal/domain/disk.ts';
import { mac } from '../__setup__/homes.ts';

const listed = caches.map((cache) => cache.folder);

const home = '/home/admin';

// value: the lines a free runs, one for each folder, handed as a word of its own beside the home.
const lines = rebuilt.map((folder) => clearing(home, folder).join(' '));

// value: the one line of a free whose folder is typed.
const typedLine = clearing(home, '.cache').join(' ');

const half =
    'Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n';

// value: a machine of that name, told what its disk holds and that the free it runs ends well.
function answered(name: string): Machine {
    const machine = newMachine(name, storage(), 'linux')
        .answer(half, 0, 'df', '-Pk', '/')
        .answer(`${home}\n`, 0, 'printenv', 'HOME');
    for (const folder of rebuilt) {
        machine.answer('', 0, ...clearing(home, folder));
    }
    return machine;
}

// value: what a command answered, its exit and the start of what it refused, and what its machine ran.
function told(said: readonly [number, string, string], machine: Machine): unknown {
    const [exit, answer, refused] = said;
    return { answer, exit, ran: machine.ran, refused: refused.split(':')[0] ?? '' };
}

// value: what a free that ended well is told as, by the lines it ran.
function done(...ran: readonly string[]): unknown {
    return {
        answer: '{"machine":"dev","free":5120}\n',
        exit: 0,
        ran: ['printenv HOME', ...ran, 'df -Pk /'],
        refused: '',
    };
}

describe('free', () => {
    afterEach(settled);

    test('testAFreeRemovesTheFoldersItNamesAndMatchesNoPattern: each folder of the table handed as a word of its own below the home, and no pattern', async () => {
        // Given - the table of what a free empties, and a machine that lets each folder go
        const dev = answered('dev');

        // When - the machine is freed
        await dev.command('storage', 'free', '--on', 'dev', '--yes');

        // Then - the table names the caches the page lists and the home's cache, and the free ran one line for each, by its name
        expect(rebuilt).toStrictEqual([
            'Library/Developer/Xcode/DerivedData',
            '.npm/_cacache',
            '.cache',
        ]);
        expect(dev.ran).toStrictEqual(['printenv HOME', ...lines, 'df -Pk /']);
    });

    test('a free removes what the page lists: the folders the read sizes are the folders of the table a free empties, in its order', () => {
        // Given - the caches the read sizes and the page lists as what can be rebuilt (plan amendment 158 (S3))
        const sized = listed;

        // Then - they are the folders a free empties, no more and no fewer
        expect(sized).toStrictEqual([...rebuilt]);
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

        // Then - only the free whose folder was typed and confirmed emptied it; the one with no yes looked at it alone, and the others ran nothing
        const freed = {
            answer: '{"machine":"This Mac","free":5120}\n',
            exit: 0,
            ran: ['printenv HOME', typedLine, 'df -Pk /'],
            refused: '',
        };
        const refused = { answer: '', exit: 2, ran: [], refused: 'storage.home-cache' };
        expect(said).toStrictEqual([
            refused,
            {
                answer: '',
                exit: 2,
                ran: ['printenv HOME', looking(home, '.cache').join(' ')],
                refused: 'confirmation.needed',
            },
            freed,
            refused,
        ]);
    });

    test('on another machine a yes frees every folder, the folder typed frees it alone, and another folder is refused', async () => {
        // Given - a machine of the fleet, told what its disk holds and that the free ends well
        const asked = [['--yes'], ['--folder', '.cache', '--yes'], ['--folder', '.npm', '--yes']];

        // When - it is freed with a yes alone, with the folder typed, and with another folder typed
        const said: unknown[] = [];
        for (const words of asked) {
            const dev = answered('dev');
            said.push(told(await dev.command('storage', 'free', '--on', 'dev', ...words), dev));
        }

        // Then - the first empties every folder, the second .cache alone, the third runs nothing
        expect(said).toStrictEqual([
            done(...lines),
            done(typedLine),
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
