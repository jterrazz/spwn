import { createHash } from 'node:crypto';

import { needsConfirmation, refused } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import { isNamed, mismatch, named, typedOf } from './confirmation.ts';
import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

export const shared = new Mode({
    code: 'confirmation.name-shared',
    repair: 'type after --confirm the id of the one you mean',
    type: refused,
    when: 'more than one has the name typed after --confirm, so nothing ran',
});

export const changed = new Mode({
    code: 'confirmation.changed',
    repair: 'look at it as it is now, then type the name it has now',
    type: needsConfirmation,
    when: 'nothing ran: what the question was about was renamed or made again since, so it is asked again',
});

// value: a thing a person knows by its name and every program by its id, as it is now: the ids of the others that have
// its very name, and the mark of what it is, which a rename and a new make each change; empty when nothing tells it.
export type Known = {
    readonly id: string;
    readonly name: string;
    readonly others: readonly string[];
    readonly seen: string;
};

const seenKey = Symbol('confirmation.seen');

// value: the mark a face was served when it opened its question, which goes back with the word.
export function shownAs(context: Context, seen: string): Context {
    return seen === '' ? context : withValue(context, seenKey, seen);
}

export function shownOf(context: Context): string {
    const seen = value(context, seenKey);
    return typeof seen === 'string' ? seen : '';
}

export function markOf(id: string, name: string, made: string): string {
    return createHash('sha256')
        .update(JSON.stringify([id, name, made]))
        .digest('hex')
        .slice(0, 16);
}

// invariant: a word typed gives the word when it is the very name the thing has now, or its id, for a script; never
// another case of the name. A name two things have is refused with their ids, and a thing renamed or made again since
// the question was opened is asked again, by the name it has now, whatever is typed. A face that sends no mark keeps
// the word it always had: the very text it asked the call by. With nothing typed, nothing is judged.
export function recognised(context: Context, known: Known): Context {
    const typed = typedOf(context);
    if (typed === '') {
        return context;
    }
    const seen = shownOf(context);
    if (seen !== '' && seen !== known.seen) {
        throw changed.of(`${known.name}, whose id is ${known.id}`);
    }
    if (typed === known.id) {
        return named(context, typed);
    }
    const isName = typed.normalize('NFC') === known.name;
    if (isName && known.others.length > 0) {
        throw shared.of(`${known.name}: ${[known.id, ...known.others].join(', ')}`);
    }
    if (isName || (seen === '' && isNamed(context))) {
        return named(context, typed);
    }
    throw mismatch.of(`${typed}, where the command acts on ${known.name}`);
}
