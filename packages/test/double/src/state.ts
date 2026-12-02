import type { Fields } from './condition.ts';
import { RefusedError } from './refused.ts';

// value: one state of a machine's state, as `defineState` makes it: its name, what it holds in a sentence, the state it
// starts from, and the check that takes a given value as the state's or refuses it.

export interface State<T> {
    readonly description: string;
    readonly initial: () => T;
    readonly name: string;
    readonly validate: (given: unknown) => T | undefined;
}

// value: every state the package's primitives made, by its identity, with the fields of the flat state it is a view
// of for a state of the package, none for an extension's, which holds its own value.

const made = new WeakMap<State<unknown>, readonly (keyof Fields)[] | undefined>();

function plain(value: object): boolean {
    const prototype: unknown = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
}

// invariant: a state holds JSON alone, what a snapshot carries and a restore reads back the same: text, a finite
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

// invariant: a state starts from a state that JSON can carry, and is known by its identity once made: a copy or a
// literal of the same shape is no state.

export function stateOf<T>(definition: State<T>, fields?: readonly (keyof Fields)[]): State<T> {
    const description = described(definition.description, `the state ${definition.name}`);
    if (!json(definition.initial())) {
        throw new RefusedError(
            `the first state of ${definition.name} is not JSON alone: a state holds what a snapshot can carry`,
        );
    }
    const { initial, name, validate } = definition;
    const state = Object.freeze({ description, initial, name, validate });
    made.set(state, fields);
    return state;
}

export function known(state: State<unknown>): boolean {
    return made.has(state);
}

// invariant: a machine reads and writes the states the package's primitives made, and no other.

export function fieldsOf(state: State<unknown>): readonly (keyof Fields)[] | undefined {
    if (!made.has(state)) {
        throw new RefusedError(
            `the state ${state.name} was not made by defineState: a machine holds the states the package's primitive made`,
        );
    }
    return made.get(state);
}

// invariant: a state reads a copy of what the state holds, checked by the state, never the value itself.

export function readOf<T>(state: State<T>, held: unknown): T {
    const read = state.validate(structuredClone(held));
    if (read === undefined) {
        throw new RefusedError(`the state holds a value of ${state.name} the state refuses`);
    }
    return read;
}

// invariant: a state is written with a value its check takes and JSON can carry, copied in, never held by reference.

export function takenBy<T>(state: State<T>, value: T): T {
    const taken = json(value) ? state.validate(structuredClone(value)) : undefined;
    if (taken === undefined) {
        throw new RefusedError(
            `a value of ${state.name} is refused: a state takes what its check takes, JSON alone`,
        );
    }
    return taken;
}
