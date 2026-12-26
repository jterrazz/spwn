import type { Measures } from '../../__setup__/budgets.ts';
import { states } from './rest.ts';
import type { Minute, State } from './rest.ts';

// value: the budgets of what Spwn costs at rest, read by the reader of the weights and held by their law.
export const budgetsFile = 'specs/shipped/energy/budgets.txt';

// value: what each state is measured by, over an hour: the programs started, the bytes written and the waits ended
// through the engine's kernel, all three exact; the bytes it handed the system in all, the seconds of processor and the
// wakeups, which vary.
const taken: Measures = new Map([
    ['bytes', { none: true, on: ['linux'], unit: 'bytes' }],
    ['handed', { on: ['linux'], unit: 'bytes' }],
    ['processor', { on: ['linux'], unit: 's' }],
    ['programs', { none: true, on: ['linux'], unit: 'programs' }],
    ['waits', { on: ['linux'], unit: 'waits' }],
    ['wakeups', { on: ['linux'], unit: 'wakeups' }],
]);
export const measures: Measures = new Map(
    states.flatMap((state) =>
        [...taken].map(([name, known]) => [`${state}-${name}`, known] as const),
    ),
);

const anHour = 60;

function total(counted: Readonly<Record<string, number>>): number {
    return Object.values(counted).reduce((sum, one) => sum + one, 0);
}

// value: a minute of a state as the measures say it, by the hour.
export function hourly(state: State, minute: Minute): ReadonlyMap<string, number> {
    return new Map([
        [`${state}-programs`, total(minute.counted.programs) * anHour],
        [`${state}-bytes`, total(minute.counted.bytes) * anHour],
        [`${state}-handed`, minute.handed * anHour],
        [`${state}-processor`, minute.processor * anHour],
        [`${state}-waits`, total(minute.counted.wakeups) * anHour],
        [`${state}-wakeups`, minute.woken * anHour],
    ]);
}

// value: the share of the processors others keep past which a second of processor or a wakeup is no measure of Spwn.
const crowded = 0.5;

const varies = /^\S+-(?:processor|wakeups) \S+ is /u;

// invariant: what is above its budget is red as it is read, but for processor and wakeups alone on a machine others kept
// busy: that minute is told too loaded to judge. It never passes, and an exact measure is red however loaded the machine.
export function weighed(red: readonly string[], busy: number): readonly string[] {
    return red.length > 0 && busy > crowded && red.every((one) => varies.test(one))
        ? [
              `too loaded to judge, run it again: others kept ${String(Math.round(busy * 100))} % of the processors`,
          ]
        : red;
}
