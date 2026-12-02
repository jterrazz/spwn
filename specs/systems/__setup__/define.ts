import { said } from './program.ts';
import type {
    Answer,
    Caller,
    Claim,
    Fields,
    Model,
    Process,
    Respond,
    Slice,
    State,
} from './program.ts';
import { RefusedError } from './refused.ts';
import { json } from './slice.ts';

// value: a slice of state as a program's answer holds it: read a copy, write a value the slice takes.

export interface SliceHandle<T> {
    readonly read: () => T;
    readonly write: (value: T) => void;
}

// value: what an extension's claim is handed for one run: the words its shape named, what it reads on its input, and
// a handle on each slice its program declares, never the state itself.

export interface Invocation {
    readonly slice: <T>(slice: Slice<T>) => SliceHandle<T>;
    readonly stdin: string;
    readonly words: Readonly<Record<string, string>>;
}

interface Shaped {
    readonly as?: Caller;
    readonly keyed?: boolean;
    readonly shape: string;
}

// value: a claim as an extension writes it: its shape, and its answer through the handles of its slices.

export interface ProgramClaim extends Shaped {
    readonly answer: (run: Invocation) => Partial<Answer>;
}

// value: a claim of the package's own programs, over the flat state they read until each of its fields is a slice
// (TEST-SYSTEM 2.7): never an extension's.

export interface Responding extends Shaped {
    readonly respond: Respond;
}

// value: who declared a program no system has, when, and why: a stand-in with no real answer to attest.

export interface Declared {
    readonly at: string;
    readonly by: string;
    readonly why: string;
}

// value: a program as its definition says it: its name, its claims, the slices it reads and writes, where it lives on
// each system that has it, and either who declared it or the folder of the ledgers it is held to.

export interface ProgramDefinition {
    readonly claims: readonly (ProgramClaim | Responding)[];
    readonly declared?: Declared;
    readonly env?: readonly string[];
    readonly ledgers?: string;
    readonly observe?: (state: State) => string[];
    readonly path?: Readonly<Record<string, string>>;
    readonly program: string;
    readonly serves?: Readonly<Record<string, Process>>;
    readonly slices?: readonly Slice<unknown>[];
}

// value: a program a machine runs: a model of the kit, with what its definition said beside it, and whether one of
// its claims answers the flat state.

export interface Program extends Model {
    readonly declared?: Declared;
    readonly flat: boolean;
    readonly ledgers?: string;
    readonly path: Readonly<Record<string, string>>;
    readonly slices: readonly Slice<unknown>[];
}

const named = /^[a-z][\da-z-]*(?:\/[a-z][\da-z-]*)?$/u;

// invariant: a slice is named by its owner, the package's bare and an extension's `<folder>/<name>`, and starts from
// a state that JSON can carry and its own check takes.

export function defineState<T>(definition: {
    readonly initial: () => T;
    readonly name: string;
    readonly validate: (given: unknown) => T | undefined;
}): Slice<T> {
    if (!named.test(definition.name)) {
        throw new RefusedError(
            `a slice is named \`<owner>/<name>\` or by the package, in lower-case words: \`${definition.name}\` is not`,
        );
    }
    if (!json(definition.initial())) {
        throw new RefusedError(
            `the first state of ${definition.name} is not JSON alone: a slice holds what a snapshot can carry`,
        );
    }
    return Object.freeze({ ...definition });
}

function handed(
    program: string,
    slices: readonly Slice<unknown>[],
    next: State,
): Invocation['slice'] {
    return <T>(slice: Slice<T>): SliceHandle<T> => {
        if (!slices.some((declared) => declared.name === slice.name)) {
            throw new RefusedError(
                `\`${program}\` reaches the slice ${slice.name}, which it does not declare: a program declares every slice it reads or writes`,
            );
        }
        return {
            read: () => next.read(slice),
            write: (value) => {
                next.write(slice, value);
            },
        };
    };
}

function claimOf(
    program: string,
    slices: readonly Slice<unknown>[],
    claim: ProgramClaim | Responding,
): Claim {
    if ('respond' in claim) {
        return claim;
    }
    const { answer, ...shaped } = claim;
    return {
        ...shaped,
        respond: (state, words, stdin) => {
            const next = state.clone();
            return [said(answer({ slice: handed(program, slices, next), stdin, words })), next];
        },
    };
}

// invariant: a definition is frozen once made; an extension's claim is turned into one the machine runs, over a copy
// of the state that becomes the next only through the handles of the slices its program declares.

export function defineProgram(definition: ProgramDefinition): Program {
    const { claims, path = {}, slices = [], ...rest } = definition;
    return Object.freeze({
        ...rest,
        claims: Object.freeze(claims.map((claim) => claimOf(definition.program, slices, claim))),
        flat: claims.some((claim) => 'respond' in claim),
        path: Object.freeze({ ...path }),
        slices: Object.freeze([...slices]),
    });
}

// value: a system a machine is made of: its name, the programs it has by name, whether its user runs as root by
// `sudo -n`, and the state a fresh machine of it starts from.

export interface SystemDefinition {
    readonly ground: Partial<Fields>;
    readonly name: string;
    readonly programs: readonly string[];
    readonly sudo: boolean;
}

export function defineSystem(definition: SystemDefinition): SystemDefinition {
    return Object.freeze({ ...definition, programs: Object.freeze([...definition.programs]) });
}

// value: what a seed lays on a fresh machine, again at each reset: files of the home by their path under it, and
// values of slices by their names.

export interface Seed {
    readonly files: Readonly<Record<string, string>>;
    readonly slices: Readonly<Record<string, unknown>>;
}

export function defineSeed(given: Partial<Seed>): Seed {
    const slices = given.slices ?? {};
    if (!json(slices)) {
        throw new RefusedError(
            'a seed lays JSON alone in a slice: a snapshot carries what it laid',
        );
    }
    return Object.freeze({
        files: Object.freeze({ ...given.files }),
        slices: Object.freeze({ ...slices }),
    });
}
