import { briefs, document, fits, holds, notice, patterns, table, tiles } from '../page.ts';
import type { Block } from '../page.ts';

const machines = table({ columns: ['Name'], none: 'No machine.', title: 'Machines' });
const heading = notice({ tone: 'plain' });

const cases: readonly (readonly [string, string, readonly Block[], string])[] = [
    [
        'a dashboard with everything',
        'dashboard',
        [heading, tiles(), briefs(), machines, machines],
        '',
    ],
    ['a table with its notice', 'table', [heading, machines], ''],
    ['an empty page of any', 'settings', [], ''],
    [
        'tiles in a table',
        'table',
        [tiles()],
        'block 1 is a tiles, which the pattern table does not hold: it holds [notice table]',
    ],
    [
        'two tables in a table',
        'table',
        [machines, machines],
        'the pattern table holds one table, and the page has 2',
    ],
    [
        'a table in a gallery',
        'gallery',
        [machines],
        'block 1 is a table, which the pattern gallery does not hold: it holds [notice cards]',
    ],
    [
        'no pattern',
        'wall',
        [],
        'the pattern "wall" is none of [dashboard table object gallery document settings]',
    ],
];

describe('pattern', () => {
    test.each(cases)(
        'testAPatternRefusesABlockItDoesNotHold: %s',
        (_name, pattern, blocks, want) => {
            // Given - a page of blocks, and the pattern it is drawn in

            // Then - the pattern says what it holds, and a word that is no pattern is refused
            expect(fits(document({ blocks, says: 'It.' }), pattern)).toBe(want);
        },
    );

    test('testAPatternRefusesABlockItDoesNotHold: six patterns, each holding something', () => {
        // Given - the patterns the brick accepted

        // Then - there are six, and each holds at least one kind of block
        expect(patterns).toHaveLength(6);
        expect(patterns.map((one) => holds(one).length > 0)).toStrictEqual(
            patterns.map(() => true),
        );
    });
});
