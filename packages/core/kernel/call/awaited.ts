import {
    isGiven,
    isNamed,
    markNeeded,
    nameNeeded,
    needed,
    wordNeeded,
} from '../confirmation/confirmation.ts';
import type { Action } from '../confirmation/confirmation.ts';
import type { Context } from '../confirmation/context.ts';
import type { FailureError } from '../failure/failure.ts';
import type { Mode } from '../failure/mode.ts';
import { Restated } from '../failure/restated.ts';
import { calledBy } from './caller.ts';
import { decode } from './inputs.ts';
import { badInput, field, worded } from './meta.ts';
import type { Marked, Meta } from './meta.ts';
import { spelledOf } from './spelled.ts';

type Document = Readonly<Record<string, unknown>>;

// value: what a call sees as it asks for its word: words said after what it is about to do, the mark of the very thing
// it is about, which goes back with the word, or both; and what to do in the call's own words, when it says more than the
// question does.
export type Sight =
    | (Partial<Marked> & Pick<Marked, 'seen'> & { readonly repair?: string })
    | string;

// value: the question of a call that waits for its word, with what it sees; empty words and an empty mark add nothing.
export function question(mode: Mode, consequence: string, found: Sight): FailureError {
    const {
        now = '',
        repair,
        seen,
    } = typeof found === 'string' ? { now: found, repair: undefined, seen: '' } : found;
    const asks = repair === undefined ? mode : new Restated(mode, { repair });
    return asks.asking(now === '' ? consequence : `${consequence}; ${now}`, seen);
}

export function decoded(meta: Meta, raw: string): Document {
    try {
        return decode(meta.inputs, meta.declared, raw);
    } catch (error) {
        throw badInput.because(spelledOf(meta.name), error);
    }
}

// invariant: a call erases when its input gives its switch, read as the call reads it; a yes alone never confirms it.
function erases(meta: Meta, raw: string): boolean {
    return meta.erases !== '' && field(raw, meta.erases) === 'true';
}

// invariant: a conditional yes follows the one argument as the call itself reads it. The call already holds
// the decoded document. Observers given only the wire input use the same decoder for a conditional yes.
export function asksFor(meta: Meta, source: Document | string): boolean {
    if (meta.yesFor === undefined) {
        return true;
    }
    const document = typeof source === 'string' ? decoded(meta, source) : source;
    const positional = meta.inputs.find((one) => one.argument);
    const argument = positional === undefined ? undefined : document[positional.name];
    return typeof argument !== 'string' || meta.yesFor.includes(argument);
}

// invariant: a machine has no person's word, so a call that waits for a name takes from it the mark of the very thing
// it means, with the yes, and only where the call declares one: what the mark is held against is the call's to judge.
function markOnly(context: Context, meta: Meta, raw: string): string | undefined {
    return calledBy(context) === undefined || typeof meta.scope !== 'object'
        ? undefined
        : meta.scope.marked?.(raw);
}

// value: what a call named by a word still waits for: that name of a person, or its mark of a machine.
function nameless(context: Context, meta: Meta, raw: string): Mode | undefined {
    if ((meta.names === '' && !erases(meta, raw)) || isNamed(context)) {
        return undefined;
    }
    const mark = erases(meta, raw) ? undefined : markOnly(context, meta, raw);
    if (mark === undefined) {
        return nameNeeded;
    }
    return mark === '' ? markNeeded : undefined;
}

// value: the word a call still waits for before it runs, and what it is about to do; none when it waits for none.
// A preview runs nothing.
export function awaited(
    bound: { readonly confirm: ((input: Document) => Action) | undefined; readonly meta: Meta },
    context: Context,
    raw: string,
    document: Document,
): readonly [Mode, string] | undefined {
    const { confirm, meta } = bound;
    const word = worded(meta, raw);
    if (confirm === undefined || (meta.when !== '' && !word) || !asksFor(meta, document)) {
        return undefined;
    }
    const action = confirm(document);
    if (action.shows === true) {
        return undefined;
    }
    const about = action.consequence;
    if (word && !isNamed(context)) {
        return [wordNeeded, `${meta.word}: ${about}`];
    }
    const unnamed = nameless(context, meta, raw);
    if (unnamed !== undefined) {
        return [unnamed, about];
    }
    return isGiven(context) ? undefined : [needed, about];
}
