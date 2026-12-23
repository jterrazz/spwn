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
