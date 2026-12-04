import { needsConfirmation, refused } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

// value: what a call is about to destroy, as the words a person reads before saying yes.
export type Action = { readonly consequence: string };

// value: the verb of what a call does, for an action of a call that destroys nothing, by the action `doing` made.
const verbs = new WeakMap<Action, string>();

// invariant: an action made here says the verb of what its call does in place of "destroys" when the call is asked for
// the word (plan amendment 138 (Q4)); the action itself is the one every call hands, so no surface of the API changes.
export function doing(does: string, action: Action): Action {
    verbs.set(action, does);
    return action;
}

// value: the three ways a call waits for the word, said in the verb of what it does.
export type Asked = { readonly nameNeeded: Mode; readonly needed: Mode; readonly wordNeeded: Mode };

function askedIn(does: string, worded: string, read: string): Asked {
    return {
        nameNeeded: new Mode({
            code: 'confirmation.name-needed',
            repair: `read ${read}, then run it again with --confirm and that name`,
            type: needsConfirmation,
            when: `the call ${does} what is named above, and its name was not typed again to confirm it`,
        }),
        needed: new Mode({
            code: 'confirmation.needed',
            repair: `read ${read}, then run it again with --yes`,
            type: needsConfirmation,
            when: `the call ${does} what is named above, and nothing confirmed it`,
        }),
        wordNeeded: new Mode({
            code: 'confirmation.word-needed',
            repair: `read ${read}, then run it again with --confirm and the word its usage writes after it`,
            type: needsConfirmation,
            when: `the call ${worded} what is named above, and its word was not typed after --confirm`,
        }),
    };
}

const destroying = askedIn('destroys', 'destroys or opens', 'what is lost');

export const { nameNeeded, needed, wordNeeded } = destroying;

const doings = new Map<string, Asked>();

// invariant: a call is asked for the word in the words of what it does: the same codes and types, its sentence and
// repair saying the verb its action gives, never "destroys" for a call that destroys nothing; an action that gives
// none destroys.
export function asking(action: Action): Asked {
    const does = verbs.get(action);
    if (does === undefined) {
        return destroying;
    }
    const known = doings.get(does) ?? askedIn(does, does, 'what it does');
    doings.set(does, known);
    return known;
}

// invariant: a call that waits for the word, asked again for a name, keeps the verb of what it does.
export function asName(mode: Mode): Mode {
    for (const asked of [destroying, ...doings.values()]) {
        if (asked.needed.when === mode.when) {
            return asked.nameNeeded;
        }
    }
    return nameNeeded;
}

export const mismatch = new Mode({
    code: 'confirmation.mismatch',
    repair: 'type after --confirm the very name the command acts on',
    type: refused,
    when: 'the name typed after --confirm is not the one the command acts on, so nothing ran',
});

const givenKey = Symbol('confirmation.given');
const namedKey = Symbol('confirmation.named');
const typedKey = Symbol('confirmation.typed');

// invariant: the word is given by the surface a person or an agent speaks through, never by a brick.
export function given(context: Context): Context {
    return withValue(context, givenKey, true);
}

export function isGiven(context: Context): boolean {
    return value(context, givenKey) === true;
}

// invariant: a name typed again after `--confirm` and matched by the process that holds the call gives the word too.
export function named(context: Context, name: string): Context {
    return withValue(given(context), namedKey, name);
}

export function isNamed(context: Context): boolean {
    return typeof value(context, namedKey) === 'string';
}

// invariant: the name is kept, for a call asked of another process carries the name typed, never the match.
export function namedOf(context: Context): string {
    const name = value(context, namedKey);
    return typeof name === 'string' ? name : '';
}

// invariant: a name typed for This Mac, which no surface can match, is carried as typed and gives no word.
export function typed(context: Context, name: string): Context {
    return withValue(context, typedKey, name);
}

export function typedOf(context: Context): string {
    const name = value(context, typedKey);
    return typeof name === 'string' ? name : '';
}
