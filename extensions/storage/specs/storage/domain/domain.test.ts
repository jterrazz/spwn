import {
    absent,
    home,
    megabytes,
    nearlyFull,
    read,
    size,
    sizing,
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
    test('testADiskIsReadFromWhatDfPrints: its size and what is free, in megabytes, and the first names its volume', () => {
        // Given - what df prints of a disk and of a folder of another machine, and what a shell prints with no df
        const shared = printed.replace('/dev/disk1', 'nas:/home');

        // Given - a Mac's, whose volume shares its disk with others: 926 GB of size, 780 of its own, 94 free
        const mac =
            'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/disk3s5 970981376 817889280 98566144 90% /System/Volumes/Data\n';

        // Then - all that is not free is used, so the disk is as large as every page says
        expect(read(mac)).toStrictEqual({ free: 96_256, used: 851_968, volume: '/dev/disk3s5' });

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
        // Given - what du ends with, prints and says on its errors, for a folder sized, absent, partly lost and refused
        const at = '/guest/.npm/_cacache';
        const reads: readonly (readonly [number, string, string, number])[] = [
            [0, '3072\t.npm/_cacache\n', '', 3],
            [0, '1\t.npm/_cacache\n', '', 1],
            [1, '', `du: cannot access '${at}': No such file or directory\n`, absent],
            [1, '', `du: ${at}: No such file or directory\n`, absent],
            [1, `8\t${at}\n`, `du: cannot access '${at}/x': No such file or directory\n`, unread],
            [1, `16\t${at}\n`, `du: cannot read directory '${at}/x': Permission denied\n`, unread],
            [1, `4\t${at}\n`, `du: cannot read directory '${at}': Permission denied\n`, unread],
            [1, '', `du: ${at}: Permission denied\n`, unread],
            [1, '', '', unread],
            [0, '', '', unread],
            [0, 'total\n', '', unread],
            [127, '', '', unread],
        ];

        // Then - each is sized as it ended, and a gap is never a zero nor an absence
        expect(reads.map(([exit, output, errors]) => size(exit, output, errors))).toStrictEqual(
            reads.map((one) => one[3]),
        );
    });

    test('a folder is sized by a du asked in English, whose words alone tell one not there from one not read', () => {
        // Given - the folder of a home
        const asked = sizing('/guest/.cache');

        // Then - the locale is set for the one run
        expect(asked.join(' ')).toBe('/usr/bin/env LC_ALL=C /usr/bin/du -skPx /guest/.cache');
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
