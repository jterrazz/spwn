import { markerForm, openCell } from '../linux/cell.ts';
import { mounted } from '../linux/folder.ts';
import { collected, failure, pattern, real } from '../real.ts';

// value: the JUnit report of a listing run of a describe `runner`, an inner describe in it, its last test named as given.
const report = (last: string): string =>
    [
        '<testsuite name="runner.real.test.ts" file="runner.real.test.ts">',
        '<testsuite name="runner">',
        '<testcase name="exit &quot;300&quot; &lt;is&gt; refused"><skipped /></testcase>',
        '<testsuite name="groups">',
        '<testcase name="a signal ends them"><skipped /></testcase>',
        '</testsuite>',
        `<testcase name="${last}"><skipped /></testcase>`,
        '</testsuite>',
        '</testsuite>',
    ].join('\n');

// invariant: what decides a tier is pure and holds on any host: the marker's words, the name a cell is asked to run,
// the names a file declares, and the mount that holds a folder.
describe('tiers', () => {
    test('the marker of R takes the guests the owner named and the runner of real.yaml, and no other words', () => {
        // Given - each marker a guest or a runner holds, and words that are not one
        const taken = ['tmp-bench3', 'tmp-bench4', 'tmp-bench5', 'tmp-bench6', 'tmp-desktop1-build']
            .map(
                (guest) =>
                    `${guest} throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01`,
            )
            .concat(
                'github-actions throwaway runner, marked for TIER-R by amendment 61, 2026-12-02',
            );
        const refused = [
            'development-linux throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01',
            'tmp-bench2 throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01',
            'tmp-bench3 throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01 and more',
            '',
        ];

        // Then - each guest is taken by its own name, and the others refused
        expect(taken.filter((words) => !markerForm.test(words))).toStrictEqual([]);
        expect(refused.filter((words) => markerForm.test(words))).toStrictEqual([]);
    });

    test('a test is asked for by its whole name, every sign of a pattern escaped', () => {
        // Given - a describe and a test whose names hold the signs of a pattern
        const asked = pattern('runner (bounded)', 'exit 300 is refused? [yes] $HOME ^ |');

        // Then - the pattern matches that name alone
        expect(
            new RegExp(asked, 'u').test('runner (bounded) exit 300 is refused? [yes] $HOME ^ |'),
        ).toBe(true);
        expect(
            new RegExp(asked, 'u').test(
                'runner (bounded) exit 300 is refused? [yes] $HOME ^ | too',
            ),
        ).toBe(false);
    });

    test('the names of a describe are read from a listing run, and two alike are refused', () => {
        // Given - the report of a listing run, with an inner describe, a sign escaped, and a name declared twice

        // Then - each name is said as bun test joins it, and the second report is refused
        expect(collected('runner', report('a child'))).toStrictEqual([
            'exit "300" <is> refused',
            'groups a signal ends them',
            'a child',
        ]);
        expect(() =>
            collected('runner', report('exit &quot;300&quot; &lt;is&gt; refused')),
        ).toThrow('refused: runner declares "exit "300" <is> refused" twice');
    });

    test('a name of tier R that holds a tab or a line break is refused, in a describe or a test', () => {
        // Given - a report whose test names hold a tab and a line break, as bun test escapes them

        // Then - each is refused with the sentence, and so is a describe named with a tab
        expect(() => collected('runner', report('a&#9;tab'))).toThrow(
            String.raw`refused: runner names "a\ttab"`,
        );
        expect(() => collected('runner', report('a&#10;line'))).toThrow(
            'a name of tier R is one line',
        );
        expect(() => {
            real.describe('run\tner', { on: ['linux'] }, () => undefined);
        }).toThrow(String.raw`refused: real.describe names "run\tner"`);
    });

    test('a describe of tier R declared on no system is refused on any host', () => {
        // Given - a declaration whose list of systems is empty

        // Then - it is refused before anything is registered
        expect(() => {
            real.describe('nowhere', { on: [] }, () => undefined);
        }).toThrow('refused: nowhere is declared on no system');
    });

    test('a cell declared past the ceiling of its root or its memory is refused before it opens', async () => {
        // Given - a root of 513 MiB, a memory of 3 GiB, and a memory of 2048 MiB, each asked of openCell
        const told = await Promise.all(
            [{ size: '513m' }, { memory: '3g' }, { memory: '2048m' }].map(
                async (declared) =>
                    await openCell(['true'], declared).then(
                        () => 'opened',
                        (error: unknown) =>
                            error instanceof Error ? error.message : String(error),
                    ),
            ),
        );

        // Then - the first two are refused with their ceiling; the third is under it, and wants only a run
        expect(told).toStrictEqual([
            'refused: a cell is declared with the size 513m, at most 512m, which enter.sh cannot take',
            'refused: a cell is declared with the memory 3g, at most 2g, which enter.sh cannot take',
            'refused: a cell opens inside a run that make real began, and none is going on',
        ]);
    });

    test('a cell that failed on a full disk says the run shares one image, and a cell that failed otherwise does not', () => {
        // Given - a cell whose output says its disk was full, and one that failed an assertion
        const full = failure(
            'floods',
            { code: 1, stderr: 'ENOSPC: no space left on device, write', stdout: '' },
            0,
        );
        const plain = failure(
            'asserts',
            { code: 1, stderr: 'expect(received).toBe(expected)', stdout: '' },
            0,
        );

        // Then - only the first names the neighbour that may have filled the image
        expect([
            full.includes('a neighbour may have filled it'),
            plain.includes('neighbour'),
        ]).toStrictEqual([true, false]);
    });

    test('the mount that holds a folder is the longest that leads to it, the last mounted when two stand at one place', () => {
        // Given - a table of mounts as /proc/self/mountinfo writes it
        const table = [
            '22 1 0:20 / / rw - overlay spwn-root rw',
            '23 22 0:21 / /tmp rw - tmpfs spwn-box rw',
            '24 22 7:0 /cells/cell-1/tmp /tmp rw - ext4 /dev/loop0 rw',
            '25 22 0:22 / /run rw - tmpfs spwn-run rw',
            String.raw`26 22 0:23 / /my\040folder rw - ext4 /dev/vda1 rw`,
        ].join('\n');

        // Then - each folder is held by the mount that says it
        expect(mounted(table, '/tmp/held-1')).toBe('ext4');
        expect(mounted(table, '/run/user')).toBe('tmpfs');
        expect(mounted(table, '/etc')).toBe('overlay');
        expect(mounted(table, '/tmpfiles')).toBe('overlay');
        expect(mounted(table, '/my folder/x')).toBe('ext4');
    });
});
