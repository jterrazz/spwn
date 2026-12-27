import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { unmade } from '../../../apps/engine/specs/whole/__setup__/homes.ts';
import { budgetsOf, judged } from '../__setup__/budgets.ts';
import { budgetsFile, hourly, measures, weighed } from './__setup__/budgets.ts';
import { minute, states } from './__setup__/rest.ts';

const root = resolve(import.meta.dir, '../../..');

// value: the counts of a process and of its threads are read in Linux's /proc.
const onLinux = process.platform === 'linux' ? describe : describe.skip;

afterEach(async () => {
    await unmade();
});

onLinux('minute', () => {
    test('a minute at rest holds to its budgets in each state, and the engine counts every program it starts', async () => {
        // Given - an engine of this tree in each state, side by side, on a stand-in for `tart`
        const { budgets } = budgetsOf(readFileSync(join(root, budgetsFile), 'utf8'), measures);

        // When - a minute of each passes
        const minutes = await Promise.all(
            states.map(async (state) => [state, await minute(state)] as const),
        );

        // Then - the machine left the engine a processor: a minute too loaded to judge, twice, never passes
        const loaded = minutes.filter(([, one]) => one.loaded).map(([state]) => state);
        expect(loaded.map((state) => `${state}: too loaded to judge, run it again`)).toStrictEqual(
            [],
        );

        // Then - none is above its budget, and the programs counted are those the stand-in saw
        const measured = new Map(minutes.flatMap(([state, one]) => [...hourly(state, one)]));
        const verdict = judged(budgets, 'linux', measured, measures);
        const red = weighed(verdict.red, Math.max(...minutes.map(([, one]) => one.busy)));
        const why = minutes.map(([state, one]) => `${state} ${JSON.stringify(one)}`);
        expect(red.length === 0 ? [] : [...red, ...why]).toStrictEqual([]);
        const counted = minutes.map(
            ([state, one]) => (hourly(state, one).get(`${state}-programs`) ?? 0) / 60,
        );
        expect(counted).toStrictEqual(minutes.map(([, one]) => one.launched));
    }, 300_000);
});
