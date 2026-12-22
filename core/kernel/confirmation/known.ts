import { createHash } from 'node:crypto';

import { needsConfirmation, refused } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import { isNamed, mismatch, named, namedOf, typedOf } from './confirmation.ts';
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

// value: a thing found by its id, and what more its fleet says of it.
export type Found = Partial<Known> & Pick<Known, 'id'>;

const seenKey = Symbol('confirmation.seen');

// value: the mark a face was served when it opened its question, which goes back with the word.
export function shownAs(context: Context, seen: string): Context {
    return seen === '' ? context : withValue(context, seenKey, seen);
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

function digest(parts: readonly string[]): string {
    return createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 16);
}

export function markOf(creation: string, name: string): string {
    return digest([creation, name]);
}

const doubting = 'doubt:';

// value: the mark of a guest nothing proves, as it is read now.
export function doubtOf(...parts: readonly string[]): string {
    return `${doubting}${digest(parts)}`;
}

// value: the doubt the word given now answers, by its mark: any word one judged before, or that very name when it is
// said; empty when it answers none.
export function answered(context: Context, name?: string): string {
    const seen = shownOf(context);
    const word = typedOf(context) || namedOf(context);
    const given = name === undefined ? word !== '' : word === name;
    return given && seen.startsWith(doubting) ? seen : '';
}

// value: what is known by one word alone.
export function itself(word: string): Known {
    return { id: word, name: word, others: [], seen: '' };
}

// invariant: a word typed gives the word when it is the very name the thing has now, or its id, for a script; never
// another case of the name. A name two things have is refused with their ids, and a thing renamed or made again since
// the question was opened is asked again, by the name it has now, whatever is typed. A face that sends no mark keeps
// the word it always had: the very text it asked the call by. The mark of a doubt is judged by who raised it. With
// nothing typed, nothing is judged.
export function recognised(context: Context, known: Known): Context {
    const typed = typedOf(context);
    if (typed === '') {
        return context;
    }
    const seen = answered(context) === '' ? shownOf(context) : '';
    if (seen !== '' && seen !== known.seen) {
        throw changed.asking(`${known.name}, whose id is ${known.id}`, known.seen);
    }
    if (typed === known.id) {
        return named(context, typed);
    }
    const isName = typed.normalize('NFC') === known.name;
    if (isName && known.others.length > 0) {
        throw shared.of(`${known.name}: ${[known.id, ...known.others].join(', ')}`);
    }
    if (isName || (shownOf(context) === '' && isNamed(context))) {
        return named(context, typed);
    }
    throw mismatch.of(`${typed}, where the command acts on ${known.name}`);
}
