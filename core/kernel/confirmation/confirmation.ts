import { needsConfirmation, refused } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

// value: what a call is about to change, as the words a person reads before saying yes.
export type Action = { readonly consequence: string };

// invariant: one neutral sentence for every act that confirms, whatever it does (deletes, installs, stops, opens): the
// call changes what is named above, and the consequence named says how (plan amendment 139 (Q4); DIVERGENT rows of
// specs/port/divergences.md: the oracle said "destroys" for every act, an install included).
export const needed = new Mode({
    code: 'confirmation.needed',
    repair: 'read what is named above, then run it again with --yes',
    type: needsConfirmation,
    when: 'the call changes what is named above, and nothing confirmed it',
});

export const nameNeeded = new Mode({
    code: 'confirmation.name-needed',
    repair: 'read what is named above, then run it again with --confirm and that name',
    type: needsConfirmation,
    when: 'the call changes what is named above, and its name was not typed again to confirm it',
});

export const wordNeeded = new Mode({
    code: 'confirmation.word-needed',
    repair: 'read what is named above, then run it again with --confirm and the word its usage writes after it',
    type: needsConfirmation,
    when: 'the call changes or opens what is named above, and its word was not typed after --confirm',
});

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
