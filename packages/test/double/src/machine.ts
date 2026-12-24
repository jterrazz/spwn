import { asRoot, asUser, keyed, match, name } from './program.ts';
import type { Answer, Caller, Condition, Double } from './program.ts';
import { messageOf, RefusedError } from './refused.ts';
import type { Held } from './refused.ts';

// value: what a machine needs of its system: its name, its programs, the doubles a proof made up, and the attestation
// its answers are held to, none for the checks of the cases, which read what is attested from them.

export interface Host {
    readonly attestation: Ledger | undefined;
    readonly has: (needs: readonly string[]) => boolean;
    readonly double: (program: string) => Found | undefined;
    readonly doubles: () => readonly Double[];
    readonly name: string;
}

// value: the ledgers an extension's program is held to, read from the folder its definition names: what its real runs
// attested, and its own list of the answers they did not, by the path a refusal names.

export interface Ledger {
    readonly held: Held;
    readonly list: string;
}

// value: a program a machine found by its name: its double, whether it was declared, and the ledgers of an extension's
// program, none for the package's own, which are held to the package's.

export interface Found {
    readonly ledger?: Ledger;
    readonly made: boolean;
    readonly double: Double;
}

// value: the programs both systems keep in `/usr/bin`, which the code under proof names by that path, so that nothing of
// the person's answers in their place: by it or by its name, a run is the same program's.
const kept = new Set(['curl', 'du', 'nc']);

function called(program: string): string {
    const plain = program.replace(/^\/usr\/bin\//u, '');
    return kept.has(plain) ? plain : program;
}

export interface Given extends Answer {
    readonly attested: boolean;
}

function refused(argv: readonly string[], system: string): string {
    return `nobody has proven what \`${argv.join(' ')}\` answers on ${system}: add a case`;
}

function printed(env: Readonly<Record<string, string>>): string {
    const pairs = Object.keys(env)
        .toSorted()
        .map((key) => `${key}:${env[key] ?? ''}`);
    return `map[${pairs.join(' ')}]`;
}

// value: one emulated machine of a system: its state as runs leave it, the scenarios they answered by, those no real run
// attested, those of programs a proof made up, and the runs it refused.

export class Computer {
    readonly declared: string[] = [];
    readonly ran: string[] = [];
    readonly refused: string[] = [];
    state: Condition;
    readonly system: Host;
    readonly unattested: string[] = [];
    readonly #held: boolean;
    readonly #errors: RefusedError[] = [];

    constructor(system: Host, state: Condition, held: boolean) {
        this.system = system;
        this.state = state;
        this.#held = held;
    }

    // invariant: a run behind `sudo -n` is its program's run as root, on a system that has `sudo`; a `sudo` that may
    // ask for a password is refused.

    run(argv: readonly string[], stdin = ''): Given {
        if (argv[0] !== 'sudo') {
            return this.answer(asUser, argv, argv, stdin);
        }
        if (!this.system.has(['sudo'])) {
            return this.refuse(
                `${this.system.name} has no sudo: a step runs a program the system has`,
            );
        }
        if (argv.length < 3 || argv[1] !== '-n') {
            return this.refuse(refused(argv, this.system.name));
        }
        return this.answer(asRoot, argv, argv.slice(2), stdin);
    }

    serve(program: string, word: string, env: Readonly<Record<string, string>>): void {
        const serves = this.found(program)?.double.serves ?? {};
        const process = Object.hasOwn(serves, word) ? serves[word] : undefined;
        if (process === undefined) {
            this.refuse(`no double of ${program} starts a process called ${word}`);
        }
        const [next, started] = process(this.state.clone(), env);
        if (!started) {
            this.refuse(
                `nobody has proven what ${program} ${word} ${printed(env)} leaves on ${this.system.name}: add a case`,
            );
        }
        this.state = next;
    }

    observe(): Record<string, string[]> {
        const seen: Record<string, string[]> = {};
        for (const found of this.system.doubles()) {
            if (found.observe !== undefined && this.system.has([found.program])) {
                seen[found.program] = found.observe(this.state);
            }
        }
        return seen;
    }

    // invariant: a run the machine refused fails the proof that made it, even when the code under proof caught it.

    settle(): void {
        for (const error of this.#errors) {
            messageOf(error);
        }
        if (this.refused.length > 0) {
            const runs = this.refused.length === 1 ? 'run' : 'runs';
            throw new RefusedError(
                `an emulated system refused ${this.refused.length} ${runs}: ${this.refused.join('; ')}`,
            );
        }
    }

    // invariant: a run is answered by the one scenario of its program's double that matches it and runs as its caller; a
    // program the system does not have, or a run no scenario covers, is an error that names it.

    private answer(
        as: Caller,
        named: readonly string[],
        argv: readonly string[],
        stdin: string,
    ): Given {
        const [first = '', ...args] = argv;
        const program = called(first);
        const found = this.program(program, named);
        const scenario = found.double.scenarios.find(
            (each) => (each.as ?? asUser) === as && match(each, args) !== undefined,
        );
        const [given, next] = scenario?.respond(this.state, match(scenario, args) ?? {}, stdin) ?? [
            refused(named, this.system.name),
            this.state,
        ];
        if (scenario === undefined || typeof given === 'string' || given.refused) {
            return this.refuse(refused(named, this.system.name));
        }
        const shape = name(scenario, found.double.program);
        const attested = this.held(shape, found, named);
        this.state = next;
        this.ran.push(shape);
        return {
            ...given,
            attested,
            stdout: scenario.keyed === true ? keyed(given.stdout) : given.stdout,
        };
    }

    private program(program: string, named: readonly string[]): Found {
        if (named.length === 0) {
            return this.refuse(`an empty run on ${this.system.name}`);
        }
        const found = this.found(program);
        if (found === undefined) {
            return this.refuse(refused(named, this.system.name));
        }
        if (!this.system.has([program])) {
            return this.refuse(
                `${this.system.name} has no ${program}: a step runs a program the system has`,
            );
        }
        return found;
    }

    // invariant: an answer is attested when a case a real run attested on this system ran its scenario; one a line of
    // `unattested.txt` waits for, or one of `shaped.txt` holds by its shape, is given and counted; one of a program a proof made up is counted as declared; any
    // other is more than its attested row, and refused.

    private held(shape: string, found: Found, named: readonly string[]): boolean {
        if (found.made) {
            this.declared.push(shape);
            return false;
        }
        if (!this.#held) {
            return true;
        }
        const system = this.system.name;
        const ledger = found.ledger ?? this.system.attestation;
        if (ledger?.held.scenarios[system]?.includes(shape) === true) {
            return true;
        }
        if (ledger?.held.listed.includes(`${system}: ${shape}`) === true) {
            this.unattested.push(shape);
            return false;
        }
        return this.refuse(
            `nobody attested what \`${named.join(' ')}\` answers on ${system}, and no line of ${ledger?.list ?? 'unattested.txt'} waits for it: attest it on ${system}, or list it there`,
        );
    }

    private found(program: string): Found | undefined {
        try {
            return this.system.double(program);
        } catch (error) {
            return this.refuse(messageOf(error));
        }
    }

    private refuse(message: string): never {
        const error = new RefusedError(message);
        this.refused.push(message);
        this.#errors.push(error);
        throw error;
    }
}
