import { amiss, awaitsGuest, costed, costsIn, dealt, heldBy, partIn, toldBy } from '../parts.ts';

const table = '0.5 *.ts\n6 *.yaml\n9 a/dear.test.ts\n8 a/next.test.ts\n';
const files = ['a/1.test.ts', 'a/2.test.ts', 'a/3.test.ts', 'a/dear.test.ts', 'a/next.test.ts'];

// value: the report bun test writes of one file, its describe inside, as many tests as given.
const suite = (file: string, tests: number): string =>
    `  <testsuite name="${file}" file="${file}" tests="${String(tests)}" assertions="1" failures="0" skipped="0" time="1.5" hostname="h">\n    <testsuite name="inner" file="${file}" line="1" tests="${String(tests)}" time="1" hostname="h">\n    </testsuite>\n  </testsuite>\n`;

// invariant: a run in parts proves what the whole run proves, or it is red.
describe('parts', () => {
    test('a part is read from its word, and one that names none is refused', () => {
        // Given - words of a run, with a part, without, and with a part that cannot be
        const read = [partIn(['--part=2/4', './core']), partIn(['./core'])];

        // Then - the part is read, a run with none is whole, and the others are refused
        expect(read).toStrictEqual([{ index: 2, of: 4 }, undefined]);
        expect(() => partIn(['--part=5/4'])).toThrow('refused: 5/4 names no part');
        expect(() => partIn(['--part=0/4'])).toThrow('refused: 0/4 names no part');
        expect(() => partIn(['--part=2'])).toThrow('refused: 2 names no part');
        expect(() => partIn(['--part='])).toThrow('refused:  names no part');
    });

    test('files are dealt by what they cost, each in one part, a file the table does not name as well', () => {
        // Given - two dear files, and three the table leaves to their ending
        const parts = dealt(files.toReversed(), costsIn(table), 2);

        // Then - the dear ones stand apart, the rest even the parts, and nothing is lost or doubled
        expect(parts).toStrictEqual([
            ['a/3.test.ts', 'a/dear.test.ts'],
            ['a/1.test.ts', 'a/2.test.ts', 'a/next.test.ts'],
        ]);
        expect(parts.flat().toSorted()).toStrictEqual(files);
    });

    test('a part that holds no test is refused', () => {
        // Given - more parts than files
        const cost = costsIn(table);

        // Then - the part left empty is refused, never green
        expect(() => heldBy({ index: 3, of: 3 }, files.slice(0, 2), cost)).toThrow(
            'refused: part 3 of 3 holds no test, among 2 file(s)',
        );
    });

    test('a report of bun test and one of vitest each say what ran, by the path from the root', () => {
        // Given - the two shapes of a report
        const vitest = JSON.stringify({
            testResults: [
                { assertionResults: [{}], endTime: 4000, name: '/root/a/b.yaml', startTime: 1000 },
            ],
        });

        // Then - each file is told once, an inner describe aside, one told by both its paths as well
        expect([
            ...toldBy(
                `<testsuites>\n${suite('a/1.test.ts', 3)}${suite('/root/a/1.test.ts', 2)}</testsuites>`,
                '/root',
            ),
            ...toldBy(vitest, '/root'),
        ]).toStrictEqual([
            { file: 'a/1.test.ts', seconds: 3, tests: 5 },
            { file: 'a/b.yaml', seconds: 3, tests: 1 },
        ]);
    });

    test('a file no part ran, one that ran no test, one two parts ran and one of no list are each named', () => {
        // Given - the reports of parts that are not the whole
        const told = [
            { file: 'a/1.test.ts', seconds: 1, tests: 1 },
            { file: 'a/1.test.ts', seconds: 1, tests: 1 },
            { file: 'a/2.test.ts', seconds: 1, tests: 0 },
            { file: 'a/other.test.ts', seconds: 1, tests: 1 },
        ];

        // Then - each is named, and parts that are the whole are not
        expect(amiss(files.slice(0, 3), told)).toStrictEqual([
            'ran no test: a/2.test.ts',
            'ran no test: a/3.test.ts',
            'ran in 2 parts: a/1.test.ts',
            'ran, and is no file of the list: a/other.test.ts',
        ]);
        expect(amiss(['a/1.test.ts'], told.slice(0, 1))).toStrictEqual([]);
    });

    test('a file may say nothing only when each of its tests awaits the real kernel of a guest', () => {
        // Given - a file whose tests all await one, one with a test beside them, and one with none
        const guest = "test.each(realKernels())('a', () => {});\n";

        // Then - the first alone may
        expect(
            [guest, `${guest}test('b', () => {});\n`, 'const none = 1;\n'].map(awaitsGuest),
        ).toStrictEqual([true, false, false]);
    });

    test('the table a run leaves names its dear files and deals the next run by them', () => {
        // Given - a run of one dear file and many quick ones
        const quick = Array.from({ length: 9 }, (_, index) => ({
            file: `a/${String(index)}.test.ts`,
            seconds: 0.2,
            tests: 1,
        }));
        const left = costed(
            [...quick, { file: 'a/dear.test.ts', seconds: 12, tests: 1 }],
            ['7 b/kept.spec.ts'],
        );

        // Then - it is a table as the deal reads it
        expect(left).toBe('0.20 *.ts\n12.0 a/dear.test.ts\n7 b/kept.spec.ts\n');
        expect(['a/dear.test.ts', 'a/new.test.ts'].map(costsIn(left))).toStrictEqual([12, 0.2]);
    });
});
