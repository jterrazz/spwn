import { needsConfirmation, refused } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

// value: what a call is about to do, as the words a person reads before saying yes; `shows` when, so asked, it runs
// nothing and only shows what it would run, so it asks no word.
export type Action = { readonly consequence: string; readonly shows?: true };

export const needed = new Mode({
    code: 'confirmation.needed',
    repair: 'read what it does, then run it again with --yes',
    type: needsConfirmation,
    when: 'nothing ran: the call waits for your yes to what it does',
});

export const nameNeeded = new Mode({
    code: 'confirmation.name-needed',
    repair: 'read what it does, then run it again with --confirm and that name',
    type: needsConfirmation,
    when: 'nothing ran: the call waits for its name typed again after --confirm, to do what follows',
});

export const markNeeded = new Mode({
    code: 'confirmation.mark-needed',
    repair: 'ask the same with --plan, which answers the mark of what is there now as `seen`, then again with --seen, that mark and --yes',
    type: needsConfirmation,
    when: 'nothing ran: a machine says by its mark the very thing this deletes',
});

export const wordNeeded = new Mode({
    code: 'confirmation.word-needed',
    repair: 'read what it does, then run it again with --confirm and the word its usage writes after it',
    type: needsConfirmation,
    when: 'nothing ran: the call waits for its word typed after --confirm, to do what follows',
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

// value: the same context, holding no word: a call asked in it says its question again.
export function wordless(context: Context): Context {
    let said = context;
    for (const key of [givenKey, namedKey, typedKey]) {
        said = withValue(said, key, undefined);
    }
    return said;
}

// invariant: the word is given by the surface a person or an agent speaks through, never by a brick.
export function given(context: Context): Context {
    return withValue(context, givenKey, true);
}

export function isGiven(context: Context): boolean {
    return value(context, givenKey) === true;
}

// invariant: a run nobody watches, as the night's, holds no word, whatever its call was given.
export function withheld(context: Context): Context {
    return withValue(withValue(context, givenKey, false), namedKey, undefined);
}

// invariant: a run whose word is withheld is told apart from one whose word is not given yet, as a plan shown by day.
export function isWithheld(context: Context): boolean {
    return value(context, givenKey) === false;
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
