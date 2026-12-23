import {
    absent,
    home,
    megabytes,
    nearlyFull,
    read,
    size,
    unread,
} from '../../../internal/domain/disk.ts';
import { placed } from '../../../internal/domain/settings.ts';

const printed =
    'Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 9728000   757760      93% /\n';

function refusal(run: () => unknown): string {
    try {
        run();
        return 'read';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('domain', () => {
    test('testADiskIsReadFromWhatDfPrints: the third and fourth numbers of the last line, in megabytes, and the first names its volume', () => {
        // Given - what df prints of a disk and of a folder of another machine, and what a shell prints with no df
        const shared = printed.replace('/dev/disk1', 'nas:/home');

        // Then - the disk is read in megabytes with the volume it is, where it is one, and an answer that says nothing is refused
        expect(read(printed)).toStrictEqual({ free: 740, used: 9500, volume: '/dev/disk1' });
        expect(read(shared)).toStrictEqual({ free: 740, used: 9500 });
        expect(refusal(() => read('df: not found\n'))).toBe('the disk did not say what it holds');
    });

    test('testADiskIsNearlyFullUnderThePercentageFree: nearly full when less than the percentage is free', () => {
        // Given - a disk of 10,240 MB with 740 free, and one half free

        // Then - the first is nearly full at 10 % and not at 5 %, the second is not at 10 %
        expect([
            nearlyFull({ free: 740, used: 9500 }, 10),
            nearlyFull({ free: 740, used: 9500 }, 5),
            nearlyFull({ free: 5000, used: 5000 }, 10),
        ]).toStrictEqual([true, false, false]);
    });

    test('testAFileThatTakesAnySpaceCountsForAMegabyte: megabytes are whole, and any space counts for one', () => {
        // Given - zero, one byte, one megabyte and one byte past it

        // Then - each counts for the whole megabytes it takes
        expect([0, 1, 1024 * 1024, 1024 * 1024 + 1].map((bytes) => megabytes(bytes))).toStrictEqual(
            [0, 1, 1, 2],
        );
    });

    test('testAPlaceIsReadFromSettingsAsTheToolReadsIt: the place is read as npm reads it, and every other value is no place', () => {
        // Given - settings in each form npm reads, and in the forms it would read outside its model
        const cases: readonly (readonly [string, ReturnType<typeof placed>])[] = [
            ['registry=https://registry.npmjs.org/\n', { below: '', set: false, whole: '' }],
            [
                'registry=https://registry.npmjs.org/\ncache=~/.cache/npm\n',
                { below: '.cache/npm', set: true, whole: '' },
            ],
            [
                'cache = /var/tmp/npm-cache/../npm\n',
                { below: '', set: true, whole: '/var/tmp/npm' },
            ],
            ['cache=~/a\ncache=~/b\n', { below: 'b', set: true, whole: '' }],
            ['cache=~/.cache/../npm\n', { below: 'npm', set: true, whole: '' }],
            ['cache=~/../npm\n', { below: '', set: true, whole: '' }],
            ['cache=~/\n', { below: '', set: true, whole: '' }],
            ['cache=~\n', { below: '', set: true, whole: '' }],
            ['cache=rel/npm\n', { below: '', set: true, whole: '' }],
            [['cache=$', '{HOME}/npm\n'].join(''), { below: '', set: true, whole: '' }],
            ['cache=/var/$USER/npm\n', { below: '', set: true, whole: '' }],
            ['//registry.npmjs.org/:cache=~/x\n', { below: '', set: false, whole: '' }],
        ];

        // Then - each is read as its form says
        expect(
            cases.map(([settings]) => placed(new TextEncoder().encode(settings), 'cache')),
        ).toStrictEqual(cases.map(([, want]) => want));
    });

    test('testAFolderIsSizedAbsentOrUnreadNeverZeroForAGap: absent when du says it is not there, unread for every other failure, whole megabytes otherwise', () => {
        // Given - what du ends with and prints, for a folder sized, absent, partly lost, refused and unanswered
        const reads: readonly (readonly [number, string, number])[] = [
            [0, '3072\t.npm/_cacache\n', 3],
            [0, '1\t.npm/_cacache\n', 1],
            [1, "du: cannot access '/guest/.npm/_cacache': No such file or directory\n", absent],
            [1, 'du: /guest/.npm/_cacache: No such file or directory\n', absent],
            [
                1,
                "8\t/guest/.npm/_cacache\ndu: cannot access '/guest/.npm/_cacache/x': No such file or directory\n",
                unread,
            ],
            [
                1,
                "16\t/guest/.npm/_cacache\ndu: cannot read directory '/guest/.npm/_cacache/x': Permission denied\n",
                unread,
            ],
            [1, "du: cannot read directory '.npm/_cacache/x': Permission denied\n", unread],
            [0, '', unread],
            [0, 'total\n', unread],
            [127, '', unread],
        ];

        // Then - each is sized as it ended, and a gap is never a zero
        expect(reads.map(([exit, said]) => size(exit, said))).toStrictEqual(
            reads.map((one) => one[2]),
        );
    });

    test('a folder du ends 1 on and prints nothing of is absent: a machine hands the output alone, never what du said on stderr', () => {
        // Given - what a guest hands of a du of a folder not there: its exit, and an output with nothing in it
        const reads: readonly (readonly [number, string, number])[] = [
            [1, '', absent],
            [1, '\n', absent],
            [2, '', unread],
            [127, '', unread],
        ];

        // Then - absent when it ended 1 with nothing, unread for any other end
        expect(reads.map(([exit, said]) => size(exit, said))).toStrictEqual(
            reads.map((one) => one[2]),
        );
    });

    test('testAHomeIsOneWholePath: a home is the one line a machine printed, a whole clean path', () => {
        // Given - what machines print for their home
        const printedHomes: readonly (readonly [string, string])[] = [
            ['/guest\n', '/guest'],
            ['/var/guest', '/var/guest'],
            ['', ''],
            ['guest\n', ''],
            ['/guest/../root\n', ''],
            ['/guest\n/root\n', ''],
            ['/guest/\n', ''],
        ];

        // Then - one whole clean path is a home, and anything else names none
        expect(printedHomes.map(([said]) => home(said))).toStrictEqual(
            printedHomes.map(([, want]) => [want, want !== '']),
        );
    });
});
