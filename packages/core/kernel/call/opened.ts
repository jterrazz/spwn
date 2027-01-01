import type { Mode } from '../failure/mode.ts';
import type { InputOf, Inputs } from './inputs.ts';

// value: what a call asks a machine to have been given, from the least to the most.
export type Needed = 'machines:manage' | 'machines:use' | 'machines:view';

// value: a machine the call does not act on when a machine asks it: one that has a higher scope than the one that asks,
// itself, one it did not make, one its owner protected, or one that holds a secret of its owner.
export type Spared = 'higher' | 'itself' | 'others' | 'protected' | 'secret';

// value: a failure a machine reads the whole words of, which then name nothing of this Mac but the machines it may see
// and what this Mac has room for; `repair` is what it may do itself, where the mode says what its owner may.
export type Explained = { readonly mode: Mode; readonly repair?: string };

// value: a call a machine may ask: the scope it needs, the machines its input names, the ones it spares, and whether
// its input asks for what only the owner may. `tells` writes what a machine reads of its answer, field by field, so a
// field added to a document reaches no machine before somebody writes it there. `here` says, in place of the call's
// own, what names a path of the Mac; `marked`, of a call that waits for a name, the mark of the very thing a machine
// means, which stands for the name only a person types; `explains`, the failures it reads whole.
export type Opened<I extends Inputs, Out> = {
    readonly explains?: readonly Explained[];
    readonly here?: (input: InputOf<I>) => boolean;
    readonly marked?: (input: InputOf<I>) => string;
    readonly needs: Needed;
    readonly on?: (input: InputOf<I>) => readonly string[];
    readonly owner?: (input: InputOf<I>) => boolean;
    readonly spares?: readonly Spared[];
    readonly tells: (answer: Out) => Out;
};

// value: whether a machine may ask the call, which its declaration says: `never`, or what it needs. A call that says
// nothing is refused to every machine.
export type Scope<I extends Inputs, Out> = 'never' | Opened<I, Out>;

// value: the same, as composition reads it, of an input as it was sent. One that does not read names no machine and is
// the owner's.
export type Scoped = {
    readonly explains: readonly Explained[];
    readonly here?: (raw: string) => boolean;
    readonly marked?: (raw: string) => string;
    readonly needs: Needed;
    readonly on: (raw: string) => readonly string[];
    readonly owner: (raw: string) => boolean;
    readonly spares: readonly Spared[];
    readonly tells: (answer: unknown) => unknown;
};

// value: what the description of a call says of it; absent for a call that said nothing, which no machine may ask.
export type Openness = { readonly scope?: 'never' | Scoped };

// value: the named fields of an answer that it holds, and no other: how a declaration writes what a machine reads.
export function only<T extends object, K extends keyof T>(one: T, keys: readonly K[]): Pick<T, K> {
    const names = new Set<PropertyKey>(keys);
    const kept = { ...one };
    for (const key of Reflect.ownKeys(kept).filter((each) => !names.has(each))) {
        Reflect.deleteProperty(kept, key);
    }
    return kept;
}
