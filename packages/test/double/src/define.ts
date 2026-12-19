import { requireExtensionFolder } from './data.ts';
import type { Folder } from './data.ts';
import { said } from './program.ts';
import type {
    Answer,
    Caller,
    Condition,
    Double,
    Fields,
    Process,
    Respond,
    Scenario,
    State,
} from './program.ts';
import { RefusedError } from './refused.ts';
import { described, json, stateOf } from './state.ts';

// value: a state of state as a program's answer holds it: read a copy, write a value the state takes.

export interface StateHandle<T> {
    readonly read: () => T;
    readonly write: (value: T) => void;
}

// value: what an extension's scenario is handed for one run: the words its shape named, what it reads on its input, and
// a handle on each state its program declares, never the state itself.

export interface Invocation {
    readonly state: <T>(state: State<T>) => StateHandle<T>;
    readonly stdin: string;
    readonly words: Readonly<Record<string, string>>;
}

interface Shaped {
    readonly as?: Caller;
    readonly keyed?: boolean;
    readonly shape: string;
}

// value: a scenario as an extension writes it: its shape, and its answer through the handles of its states.

export interface ProgramScenario extends Shaped {
    readonly answer: (run: Invocation) => Partial<Answer>;
}

// value: a scenario of the package's own programs, over the flat state they read until each of its fields is a state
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

// value: a program as its definition says it: its name, what it answers in a sentence, its scenarios, the states it reads
// and writes, where it lives on each system that has it, and who declared it when it is a stand-in, since every other
// program of an extension is held to the ledgers its extension hands in.

export interface ProgramDefinition {
    readonly scenarios: readonly ProgramScenario[];
    readonly declared?: Declared;
    readonly description: string;
    readonly env?: readonly string[];
    readonly path?: Readonly<Record<string, string>>;
    readonly program: string;
    readonly states?: readonly State<unknown>[];
}

// value: a program of the package's own, which may still answer the flat state, say what it reads of a machine, and
// start the processes a case of it needs: never an extension's.

export interface DoubleDefinition extends Omit<ProgramDefinition, 'scenarios'> {
    readonly scenarios: readonly (ProgramScenario | Responding)[];
    readonly observe?: (state: Condition) => string[];
    readonly serves?: Readonly<Record<string, Process>>;
}

// value: a program a machine runs: a double of the system, with what its definition said beside it.

export interface Program extends Double {
    readonly declared?: Declared;
    readonly description: string;
    readonly path: Readonly<Record<string, string>>;
    readonly states: readonly State<unknown>[];
}

const owned = /^[a-z][\da-z-]*\/[a-z][\da-z-]*$/u;

// invariant: an extension's state is named `<folder>/<name>`: a bare name is the package's, so no state of an
// extension takes the place of one of the package's.

export function defineState<T>(definition: State<T>): State<T> {
    if (!owned.test(definition.name)) {
        throw new RefusedError(
            `a state is named \`<owner>/<name>\`, in lower-case words, a bare name being the package's: \`${definition.name}\` is not`,
        );
    }
    return stateOf(definition);
}

function handed(
    program: string,
    states: readonly State<unknown>[],
    next: Condition,
): Invocation['state'] {
    return <T>(state: State<T>): StateHandle<T> => {
        if (!states.includes(state)) {
            throw new RefusedError(
                `\`${program}\` reaches the state ${state.name}, which it does not declare: a program declares every state it reads or writes`,
            );
        }
        return {
            read: () => next.read(state),
            write: (value) => {
                next.write(state, value);
            },
        };
    };
}

function scenarioOf(
    program: string,
    states: readonly State<unknown>[],
    scenario: ProgramScenario | Responding,
): Scenario {
    if ('respond' in scenario) {
        return scenario;
    }
    const { answer, ...shaped } = scenario;
    return {
        ...shaped,
        respond: (state, words, stdin) => {
            const next = state.clone();
            return [said(answer({ state: handed(program, states, next), stdin, words })), next];
        },
    };
}

// invariant: a definition is frozen once made; a scenario that answers through handles is turned into one the machine
// runs, over a copy of the state that becomes the next only through the handles of the states its program declares.

export function defineModel(definition: DoubleDefinition): Program {
    const { scenarios, path = {}, states = [], ...rest } = definition;
    return Object.freeze({
        ...rest,
        scenarios: Object.freeze(
            scenarios.map((scenario) => scenarioOf(definition.program, states, scenario)),
        ),
        description: described(definition.description, `\`${definition.program}\``),
        path: Object.freeze({ ...path }),
        states: Object.freeze([...states]),
    });
}

const defined = new WeakSet<Program>();

// invariant: a program defineProgram made is known by its identity alone: a copy, a spread or a literal of the same
// shape is none, so a machine never runs a scenario that reaches past the handles of its states.

export function definedProgram(program: Program): boolean {
    return defined.has(program);
}

// invariant: an extension's program answers through handles alone: whatever else its definition carries is dropped,
// and each scenario's answer is a function.

export function defineProgram(definition: ProgramDefinition): Program {
    const { declared, description, env, path, program, states } = definition;
    const scenarios = definition.scenarios.map((scenario): ProgramScenario => {
        if (typeof scenario.answer !== 'function') {
            throw new RefusedError(
                `\`${program}\` has a scenario with no answer: an extension's scenario answers through the handles of its states`,
            );
        }
        const { answer, as, keyed, shape } = scenario;
        return {
            answer,
            shape,
            ...(as === undefined ? {} : { as }),
            ...(keyed === undefined ? {} : { keyed }),
        };
    });
    const made = defineModel({
        scenarios,
        description,
        path: path ?? {},
        program,
        states: states ?? [],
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
    requireExtensionFolder(definition.folder);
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
        folder: definition.folder,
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
// values of states by their names.

export interface Seed {
    readonly files: Readonly<Record<string, SeedFile>>;
    readonly states: Readonly<Record<string, unknown>>;
}

export function defineSeed(given: Partial<Seed>): Seed {
    const states = given.states ?? {};
    if (!json({ files: given.files ?? {}, states })) {
        throw new RefusedError(
            'a seed lays JSON alone in a state: a snapshot carries what it laid',
        );
    }
    return Object.freeze({
        files: Object.freeze({ ...given.files }),
        states: Object.freeze({ ...states }),
    });
}
