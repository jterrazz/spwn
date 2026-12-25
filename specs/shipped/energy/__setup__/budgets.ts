import type { Measures } from '../../__setup__/budgets.ts';
import { states } from './rest.ts';
import type { Minute, State } from './rest.ts';

// value: the budgets of what Spwn costs at rest, read by the reader of the weights and held by their law.
export const budgetsFile = 'specs/shipped/energy/budgets.txt';

// value: what each state is measured by, over an hour: the programs started, the bytes written and the waits ended
// through the engine's kernel, all three exact; the bytes it handed the system in all, the seconds of processor and the wakeups, which vary.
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
