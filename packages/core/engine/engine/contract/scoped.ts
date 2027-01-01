import type { Handler, Meta } from '../../../kernel/call/call.ts';
import type { Caller } from '../../../kernel/call/caller.ts';
import type { Needed } from '../../../kernel/call/opened.ts';
import { value, withValue } from '../../../kernel/confirmation/context.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { from, Mode } from '../../../kernel/failure/mode.ts';

// value: what puts the gate before a call a face asks, the outermost of what wraps it, and where the full words of a
// failure go: the log of the Mac.
export type Gated = (
    handler: Handler,
    tell: (meta: Meta, says: string, asker: Caller) => void,
    refused?: Refused,
) => Handler;

// value: what is told of a call a machine was not let begin, in a context that names it as the gate read it: the call, its
// input, and why.
export type Refused = (context: Context, meta: Meta, raw: string, why: unknown) => Promise<void>;

const looking = Symbol('engine.looking');

// invariant: what is asked in it only looks, whatever its machine's scope, for good, but the calls `but` names.
export function lookingOnly(context: Context, but: readonly string[] = []): Context {
    return withValue(context, looking, but);
}

export function looksOnly(context: Context, name: string): boolean {
    const but = value(context, looking);
    return Array.isArray(but) && !but.includes(name);
}

export const scopeMissing = new Mode({
    code: 'engine.scope-missing',
    repair: 'ask the owner of this Mac to give this machine that scope',
    type: refused,
    when: 'the machine that asks was not given the scope this needs',
});

// value: the words of a call refused for a scope, and the scope it says: both are written here alone.
export function missing(said: string, asker: string, needs: Needed): string {
    return `${said}: ${asker} needs ${needs}`;
}

export function missingOf(error: unknown): string | undefined {
    const { mode, subject } = from(error);
    return mode.code === scopeMissing.code
        ? / needs (?<needs>machines:(?:view|use|manage))$/u.exec(subject)?.groups?.needs
        : undefined;
}

export const macOnly = new Mode({
    code: 'engine.mac-only',
    repair: 'ask the owner to do it on the Mac: no scope opens it to a machine',
    type: refused,
    when: 'this is asked on the Mac only, and never from a machine',
});

export const onItself = new Mode({
    code: 'engine.on-itself',
    repair: 'ask the owner to do it on the Mac',
    type: refused,
    when: 'no machine does this to itself',
});

export const notItsOwn = new Mode({
    code: 'engine.not-its-own',
    repair: 'ask the owner to do it on the Mac; `spwn machines list` says which machine made each one',
    type: refused,
    when: 'a machine does this only to the machines it made itself',
});

export const shielded = new Mode({
    code: 'engine.protected',
    repair: 'ask the owner to do it on the Mac: a protected machine is kept from the other machines',
    type: refused,
    when: 'the owner protected this machine, or nobody can tell now that they did not',
});

export const holdsSecret = new Mode({
    code: 'engine.holds-secret',
    repair: 'ask the owner to do it on the Mac',
    type: refused,
    when: 'the machine holds a secret of the owner, or nobody can tell now that it does not, so only the owner opens it',
});

export const reachesHigher = new Mode({
    code: 'engine.higher-scope',
    repair: 'ask the owner to do it on the Mac',
    type: refused,
    when: 'who reaches into a machine can act with its scopes, and it has more than the one that asks, or nobody can tell now that it does not',
});

export const unknownAsker = new Mode({
    code: 'engine.unknown-asker',
    repair: 'ask the owner to look at this machine on the Mac',
    type: refused,
    when: 'the machine that asks is not one this Mac knows now',
});

// value: a failure whose own words may say what a machine is not told.
export const untoldFailure = new Mode({
    code: 'engine.untold-failure',
    repair: 'ask the owner to read the log of Spwn on the Mac, which says why',
    type: failed,
    when: 'it did not work, and why is said on the Mac alone',
});

// value: every mode of the gate, which reaches the machine that asks as it was written.
export const gateModes: readonly Mode[] = [
    scopeMissing,
    macOnly,
    onItself,
    notItsOwn,
    shielded,
    holdsSecret,
    reachesHigher,
    unknownAsker,
    untoldFailure,
];
