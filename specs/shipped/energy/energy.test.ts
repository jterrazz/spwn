import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { unmade } from '../../../app/engine/specs/whole/__setup__/homes.ts';
import { onBase } from '../../__setup__/branch.ts';
import { budgetsOf, judged, risen, unbudgeted } from '../weight/__setup__/budgets.ts';
import { budgetsFile, hourly, measures } from './__setup__/budgets.ts';
import { minute, states } from './__setup__/rest.ts';

const root = resolve(import.meta.dir, '../../..');
const text = (): string => readFileSync(join(root, budgetsFile), 'utf8');

// value: the counts of a process and of its threads are read in Linux's /proc.
const onLinux = process.platform === 'linux' ? describe : describe.skip;

afterEach(async () => {
    await unmade();
});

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

    onLinux('at rest for a minute', () => {
        test(
            'a minute at rest holds to its budgets in each state, and the engine counts every program it starts',
            async () => {
                // Given - an engine of this tree in each state, side by side, on a stand-in for `tart`
                const { budgets } = budgetsOf(text(), measures);

                // When - a minute of each passes
                const minutes = await Promise.all(
                    states.map(async (state) => [state, await minute(state)] as const),
                );

                // Then - none is above its budget, and the programs counted are those the stand-in saw
                const measured = new Map(minutes.flatMap(([state, one]) => [...hourly(state, one)]));
                const verdict = judged(budgets, 'linux', measured, measures);
                const why = minutes.map(([state, one]) => `${state} ${JSON.stringify(one)}`);
                expect(verdict.red.length === 0 ? [] : [...verdict.red, ...why]).toStrictEqual([]);
                const counted = minutes.map(([, { counted: { programs } }]) =>
                    Object.values(programs).reduce((sum, many) => sum + many, 0),
                );
                expect(counted).toStrictEqual(minutes.map(([, one]) => one.launched));
            },
            240_000,
        );
    });
});
