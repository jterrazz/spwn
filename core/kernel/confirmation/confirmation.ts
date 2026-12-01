import * as failure from '../failure/failure.ts';
import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

// value: what a call is about to destroy, as the words a person reads before saying yes.
export type Action = { readonly consequence: string };

export const needed = new failure.Mode({
    code: 'confirmation.needed',
    repair: 'read what is lost, then run it again with --yes',
    type: failure.needsConfirmation,
    when: 'the call destroys what is named above, and nothing confirmed it',
});

export const nameNeeded = new failure.Mode({
    code: 'confirmation.name-needed',
    repair: 'read what is lost, then run it again with --confirm and that name',
    type: failure.needsConfirmation,
    when: 'the call destroys what is named above, and its name was not typed again to confirm it',
});

export const wordNeeded = new failure.Mode({
    code: 'confirmation.word-needed',
    repair: 'read what is lost, then run it again with --confirm and the word its usage writes after it',
    type: failure.needsConfirmation,
    when: 'the call destroys or opens what is named above, and its word was not typed after --confirm',
});

export const mismatch = new failure.Mode({
    code: 'confirmation.mismatch',
    repair: 'type after --confirm the very name the command acts on',
    type: failure.refused,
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

// invariant: a name typed again after `--confirm`, and matched against what the call destroys by the process that
// holds the call, gives the word too; a yes never gives this one. The name is kept, for a call asked of another
// process carries the name typed and never the match: that process matches it again.
export function named(context: Context, name: string): Context {
    return withValue(given(context), namedKey, name);
}

export function isNamed(context: Context): boolean {
    return typeof value(context, namedKey) === 'string';
}

export function namedOf(context: Context): string {
    const name = value(context, namedKey);
    return typeof name === 'string' ? name : '';
}

// invariant: a name typed after `--confirm` for a call on This Mac, which the surface cannot match since it does not
// know This Mac's name, is carried as typed and gives no word: the core that opens This Mac matches it, and gives the
// word by `named` alone when it is This Mac's name.
export function typed(context: Context, name: string): Context {
    return withValue(context, typedKey, name);
}

export function typedOf(context: Context): string {
    const name = value(context, typedKey);
    return typeof name === 'string' ? name : '';
}
