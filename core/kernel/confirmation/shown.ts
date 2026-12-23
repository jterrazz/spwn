import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

const seenKey = Symbol('confirmation.seen');

// value: the mark a face was served when it opened its question, which goes back with the word.
export function shownAs(context: Context, seen: string): Context {
    return seen === '' ? context : withValue(context, seenKey, seen);
}

// value: the same context, holding no mark.
export function unshown(context: Context): Context {
    return withValue(context, seenKey, undefined);
}

export function shownOf(context: Context): string {
    const seen = value(context, seenKey);
    return typeof seen === 'string' ? seen : '';
}

const person = 'asking';

// value: the mark a terminal sends with no name, before it asks a person one, so a doubt is said in that question.
export function personAsked(context: Context): Context {
    return shownAs(context, person);
}

// value: whether a call that waits for its name is asked by a terminal about to ask a person for it.
export function asksPerson(context: Context): boolean {
    return shownOf(context) === person;
}

// value: what a word is given for: the steps shown, and their mark.
type Judged = { readonly seen?: string | undefined; readonly steps: readonly string[] };
type Judge = (plan: Judged) => Promise<void>;

const judgeKey = Symbol('confirmation.judge');

// value: a context whose call is handed who holds the word to its plan.
export function judgedBy(context: Context, judge: Judge): Context {
    return withValue(context, judgeKey, judge);
}

function judging(found: unknown): found is Judge {
    return typeof found === 'function';
}

// invariant: a call that judges its own word plans once: the plan it is about to run is the one held to the mark shown,
// before its first step. A word that came with no mark, as a script gives it, is held to none, and its plan is not said.
export async function judged(context: Context, planned: () => Promise<Judged>): Promise<void> {
    const judge = value(context, judgeKey);
    if (judging(judge)) {
        await judge(await planned());
    }
}
