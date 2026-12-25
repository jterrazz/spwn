import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { onBase } from '../../__setup__/branch.ts';
import { budgetsOf, judged, risen, unbudgeted } from '../__setup__/budgets.ts';
import { budgetsFile, measures, weighed } from './__setup__/budgets.ts';

const root = resolve(import.meta.dir, '../../..');
const text = (): string => readFileSync(join(root, budgetsFile), 'utf8');

describe('energy', () => {
    test('the budgets are read whole, and each state has its line for each measure', () => {
        // Given - the budgets of this tree
        const read = budgetsOf(text(), measures);

        // Then - no line refused, none missing
        expect([read.refused, unbudgeted(read.budgets, measures)]).toStrictEqual([[], []]);
    });

    test('no budget rose from the base branch', () => {
        // Given - the budgets the base branch keeps, and those of this tree
        const base = onBase(budgetsFile);
        const now = budgetsOf(text(), measures).budgets;

        // Then - none rose, left or turned owed
        const was = base === undefined ? [] : budgetsOf(base, measures).budgets;
        expect(risen(was, now)).toStrictEqual([]);
    });

    test('a count of nothing holds to a budget of 0 and one more is red, where a time of nothing read nothing', () => {
        // Given - a budget of no byte, and one of processor time
        const { budgets, refused } = budgetsOf(
            'closed-no-machine-bytes linux 0 bytes\nclosed-no-machine-processor linux 10 s\n',
            measures,
        );
        const red = (bytes: number, processor: number): readonly string[] =>
            judged(
                budgets,
                'linux',
                new Map([
                    ['closed-no-machine-bytes', bytes],
                    ['closed-no-machine-processor', processor],
                ]),
                measures,
            ).red;

        // Then - 0 bytes hold, 1 is red, and 0 second is a reading that failed
        expect([refused, red(0, 10), red(1, 0)]).toStrictEqual([
            [],
            [],
            [
                'closed-no-machine-bytes linux is 1 bytes, above its budget of 0',
                'closed-no-machine-processor linux read nothing, so it holds to no budget',
            ],
        ]);
    });

    test('a time above its budget beside heavy work is too loaded to judge, and a count above is red all the same', () => {
        // Given - a time and a count above their budgets
        const time = 'closed-one-machine-processor linux is 128 s, above its budget of 20';
        const count = 'closed-one-machine-programs linux is 180 programs, above its budget of 120';

        // Then - the time alone is told so on a busy machine, red on a quiet one, and red beside the count
        const loaded = 'too loaded to judge, run it again: others kept 90 % of the processors';
        expect([
            weighed([time], 0.9),
            weighed([time], 0.1),
            weighed([time, count], 0.9),
            weighed([], 0.9),
        ]).toStrictEqual([[loaded], [time], [time, count], []]);
    });
});
