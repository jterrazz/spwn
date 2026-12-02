import { RefusedError } from './refused.ts';
import type { Fields } from './state.ts';

// value: one slice of a machine's state, as `defineState` makes it: its name, the state it starts from, and the check
// that takes a given value as the slice's or refuses it. A slice of the package names the fields of the flat state it
// is a view of; an extension's holds its own value.

export interface Slice<T> {
    readonly fields?: readonly (keyof Fields)[];
    readonly initial: () => T;
    readonly name: string;
    readonly validate: (given: unknown) => T | undefined;
}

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
