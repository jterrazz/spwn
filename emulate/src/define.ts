import type { Folder } from './data.ts';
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
import { described, json, sliceOf } from './slice.ts';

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

// value: a program as its definition says it: its name, what it answers in a sentence, its claims, the slices it reads
// and writes, where it lives on each system that has it, and who declared it when it is a stand-in, since every other
// program of an extension is held to the ledgers its extension hands in.

export interface ProgramDefinition {
    readonly claims: readonly ProgramClaim[];
    readonly declared?: Declared;
    readonly description: string;
    readonly env?: readonly string[];
    readonly path?: Readonly<Record<string, string>>;
    readonly program: string;
    readonly slices?: readonly Slice<unknown>[];
}

// value: a program of the package's own, which may still answer the flat state, say what it reads of a machine, and
// start the processes a case of it needs: never an extension's.

export interface ModelDefinition extends Omit<ProgramDefinition, 'claims'> {
    readonly claims: readonly (ProgramClaim | Responding)[];
    readonly observe?: (state: State) => string[];
    readonly serves?: Readonly<Record<string, Process>>;
}

// value: a program a machine runs: a model of the kit, with what its definition said beside it.

export interface Program extends Model {
    readonly declared?: Declared;
    readonly description: string;
    readonly path: Readonly<Record<string, string>>;
    readonly slices: readonly Slice<unknown>[];
}

const owned = /^[a-z][\da-z-]*\/[a-z][\da-z-]*$/u;

// invariant: an extension's slice is named `<folder>/<name>`: a bare name is the package's, so no slice of an
// extension takes the place of one of the package's.

export function defineState<T>(definition: Slice<T>): Slice<T> {
    if (!owned.test(definition.name)) {
        throw new RefusedError(
            `a slice is named \`<owner>/<name>\`, in lower-case words, a bare name being the package's: \`${definition.name}\` is not`,
        );
    }
    return sliceOf(definition);
}

function handed(
    program: string,
    slices: readonly Slice<unknown>[],
    next: State,
): Invocation['slice'] {
    return <T>(slice: Slice<T>): SliceHandle<T> => {
        if (!slices.includes(slice)) {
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

// invariant: a definition is frozen once made; a claim that answers through handles is turned into one the machine
// runs, over a copy of the state that becomes the next only through the handles of the slices its program declares.

export function defineModel(definition: ModelDefinition): Program {
    const { claims, path = {}, slices = [], ...rest } = definition;
    return Object.freeze({
        ...rest,
        claims: Object.freeze(claims.map((claim) => claimOf(definition.program, slices, claim))),
        description: described(definition.description, `\`${definition.program}\``),
        path: Object.freeze({ ...path }),
        slices: Object.freeze([...slices]),
    });
}

const defined = new WeakSet<Program>();

// invariant: a program defineProgram made is known by its identity alone: a copy, a spread or a literal of the same
// shape is none, so a machine never runs a claim that reaches past the handles of its slices.

export function definedProgram(program: Program): boolean {
    return defined.has(program);
}

// invariant: an extension's program answers through handles alone: whatever else its definition carries is dropped,
// and each claim's answer is a function.

export function defineProgram(definition: ProgramDefinition): Program {
    const { declared, description, env, path, program, slices } = definition;
    const claims = definition.claims.map((claim): ProgramClaim => {
        if (typeof claim.answer !== 'function') {
            throw new RefusedError(
                `\`${program}\` has a claim with no answer: an extension's claim answers through the handles of its slices`,
            );
        }
        const { answer, as, keyed, shape } = claim;
        return {
            answer,
            shape,
            ...(as === undefined ? {} : { as }),
            ...(keyed === undefined ? {} : { keyed }),
        };
    });
    const made = defineModel({
        claims,
        description,
        path: path ?? {},
        program,
        slices: slices ?? [],
        ...(declared === undefined ? {} : { declared }),
        ...(env === undefined ? {} : { env }),
    });
    defined.add(made);
    return made;
}

// value: an extension as a machine takes it: the folder of its ledgers (its cases, `attested/`, `pending.txt` and
// `unattested.txt`), which its own setup read and handed in, and the programs held to them.

export interface Extension {
    readonly folder: Folder;
    readonly programs: readonly Program[];
}

// invariant: an extension's programs are made by defineProgram and held to its ledgers: a declared stand-in is no
// extension's, and is handed to a machine's `programs`. The definition is frozen once made.

export function defineExtension(definition: Extension): Extension {
    for (const program of definition.programs) {
        if (!definedProgram(program)) {
            throw new RefusedError(
                `\`${program.program}\` was not made by defineProgram: an extension holds the programs the package's primitive made`,
            );
        }
        if (program.declared !== undefined) {
            throw new RefusedError(
                `\`${program.program}\` is declared: an extension's programs are held to its ledgers, and a stand-in is handed to a machine's programs`,
            );
        }
    }
    return Object.freeze({
        folder: Object.freeze({
            files: Object.freeze({ ...definition.folder.files }),
            path: definition.folder.path,
        }),
        programs: Object.freeze([...definition.programs]),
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

// value: a file a seed lays: its text, or its text with the permission bits and the owner it is laid with.

export type SeedFile =
    | string
    | { readonly content: string; readonly mode?: number; readonly owner?: string };

// value: what a seed lays on a fresh machine, again at each reset: files of the home by their path under it, and
// values of slices by their names.

export interface Seed {
    readonly files: Readonly<Record<string, SeedFile>>;
    readonly slices: Readonly<Record<string, unknown>>;
}

export function defineSeed(given: Partial<Seed>): Seed {
    const slices = given.slices ?? {};
    if (!json({ files: given.files ?? {}, slices })) {
        throw new RefusedError(
            'a seed lays JSON alone in a slice: a snapshot carries what it laid',
        );
    }
    return Object.freeze({
        files: Object.freeze({ ...given.files }),
        slices: Object.freeze({ ...slices }),
    });
}
