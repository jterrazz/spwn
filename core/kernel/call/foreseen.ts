import type { Context } from '../confirmation/context.ts';
import { asksPerson, marked, unshown } from '../confirmation/known.ts';
import type { Sight } from './awaited.ts';
import type { Plan } from './meta.ts';
import { planning } from './planning.ts';

export const foreseenMark = 'plan:';

// value: whether what a call answered is a plan.
export function isPlan(answer: unknown): answer is Plan {
    return typeof answer === 'object' && answer !== null && 'steps' in answer;
}

// invariant: a person asked at a terminal reads the whole plan of an act whose plan can change before their word, and
// that word is held to it. A script, which gives its word at once, is told what it always was, and no plan is read.
export async function foreseen(
    context: Context,
    plan: (context: Context) => Promise<Plan>,
): Promise<Sight> {
    if (!asksPerson(context)) {
        return '';
    }
    const { seen = '', steps, writes } = await plan(planning(unshown(context)));
    return {
        now: steps.join('; '),
        seen: `${foreseenMark}${marked([seen, JSON.stringify(steps), JSON.stringify(writes)])}`,
    };
}

// value: what a call is asked with, from its plan alone.
export function foreseeing<Rest extends readonly unknown[]>(
    plan: (context: Context, ...rest: Rest) => Promise<Plan>,
): (context: Context, ...rest: Rest) => Promise<Sight> {
    return async (context, ...rest) =>
        await foreseen(context, async (on) => await plan(on, ...rest));
}
