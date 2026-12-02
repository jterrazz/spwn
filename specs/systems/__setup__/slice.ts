import { RefusedError } from './refused.ts';
import type { Fields } from './state.ts';

// value: one slice of a machine's state, as `defineState` makes it: its name, what it holds in a sentence, the state it
// starts from, and the check that takes a given value as the slice's or refuses it.

export interface Slice<T> {
    readonly description: string;
    readonly initial: () => T;
    readonly name: string;
    readonly validate: (given: unknown) => T | undefined;
}

// value: every slice the package's primitives made, by its identity, with the fields of the flat state it is a view
// of for a slice of the package, none for an extension's, which holds its own value.

const made = new WeakMap<Slice<unknown>, readonly (keyof Fields)[] | undefined>();

function plain(value: object): boolean {
    const prototype: unknown = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
}

// invariant: a slice holds JSON alone, what a snapshot carries and a restore reads back the same: text, a finite
// number, a boolean, null, and lists and plain records of them.

export function json(value: unknown): boolean {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') {
        return true;
    }
    if (typeof value === 'number') {
        return Number.isFinite(value);
    }
    if (Array.isArray(value)) {
        return value.every(json);
    }
    return typeof value === 'object' && plain(value) && Object.values(value).every(json);
}

// invariant: a definition says what it is in a sentence of its own, which the reference of the package is generated
// from: a description that is no text, or only blanks, is none.

export function described(description: unknown, what: string): string {
    if (typeof description !== 'string' || description.trim() === '') {
        throw new RefusedError(
            `${what} has no description: a definition says what it is in a sentence, which its reference is made of`,
        );
    }
    return description;
}

// invariant: a slice starts from a state that JSON can carry, and is known by its identity once made: a copy or a
// literal of the same shape is no slice.

export function sliceOf<T>(definition: Slice<T>, fields?: readonly (keyof Fields)[]): Slice<T> {
    const description = described(definition.description, `the slice ${definition.name}`);
    if (!json(definition.initial())) {
        throw new RefusedError(
            `the first state of ${definition.name} is not JSON alone: a slice holds what a snapshot can carry`,
        );
    }
    const { initial, name, validate } = definition;
    const slice = Object.freeze({ description, initial, name, validate });
    made.set(slice, fields);
    return slice;
}

export function known(slice: Slice<unknown>): boolean {
    return made.has(slice);
}

// invariant: a machine reads and writes the slices the package's primitives made, and no other.

export function fieldsOf(slice: Slice<unknown>): readonly (keyof Fields)[] | undefined {
    if (!made.has(slice)) {
        throw new RefusedError(
            `the slice ${slice.name} was not made by defineState: a machine holds the slices the package's primitive made`,
        );
    }
    return made.get(slice);
}

// invariant: a slice reads a copy of what the state holds, checked by the slice, never the value itself.

export function readOf<T>(slice: Slice<T>, held: unknown): T {
    const read = slice.validate(structuredClone(held));
    if (read === undefined) {
        throw new RefusedError(`the state holds a value of ${slice.name} the slice refuses`);
    }
    return read;
}

// invariant: a slice is written with a value its check takes and JSON can carry, copied in, never held by reference.

export function takenBy<T>(slice: Slice<T>, value: T): T {
    const taken = json(value) ? slice.validate(structuredClone(value)) : undefined;
    if (taken === undefined) {
        throw new RefusedError(
            `a value of ${slice.name} is refused: a slice takes what its check takes, JSON alone`,
        );
    }
    return taken;
}
