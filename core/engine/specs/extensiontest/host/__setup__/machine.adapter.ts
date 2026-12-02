import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { Extension } from '../../../../../extension/extension.ts';
import { Released } from '../../../../../extension/machine.ts';
import type {
    Entry,
    Machine as Handle,
    Home,
    Ran,
    Rooted,
} from '../../../../../extension/machine.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { resolve } from '../../../../../kernel/configuration/configuration.ts';
import type { Values } from '../../../../../kernel/configuration/configuration.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Exit } from '../../../../../kernel/failure/failure.ts';
import { calls, entries, homeless, noMachine, scoped, section } from '../../../../host/host.ts';

// value: a reach of files or of root, which only the system half of the harness holds.
function unheld(name: string): never {
    throw new Error(`${name}: a machine held in memory holds no door to files and no port of root`);
}

// value: what a run of a system's machine answers: its exit status and what it printed on its two streams.
export interface Answered {
    readonly exit: number;
    readonly stderr: string;
    readonly stdout: string;
}

// value: a home a machine boots with: the folder its user has as home, and the files laid there, each by its path
// below it.
export interface Ground {
    readonly files: Readonly<Record<string, string>>;
    readonly home: string;
}

// value: a system a machine of the harness runs on: its name, and a fresh machine of it booted with a ground, or with
// the system's own home when none is given; a booted machine answers each run by the models of its programs.
export interface System {
    readonly boot: (ground?: Ground) => { readonly run: (argv: readonly string[]) => Answered };
    readonly name: string;
}

type Booted = ReturnType<System['boot']>;

// value: the files of a folder of the proof, each regular file by its path below it, as a ground lays them.
function laid(root: string): Record<string, string> {
    return Object.fromEntries(
        readdirSync(root, { recursive: true, withFileTypes: true })
            .filter((entry) => entry.isFile())
            .map((entry) => {
                const at = join(entry.parentPath, entry.name);
                return [relative(root, at), readFileSync(at, 'utf8')];
            }),
    );
}

// value: a machine held in memory, for the specs of an extension: it answers the commands it was told, or those its
// system's models answer once it is on one, and shelves the entries the extension ships. `ran` is every command asked
// of it, in order.
export class Machine implements Handle {
    readonly ran: string[] = [];
    readonly #name: string;
    readonly #of: Extension;
    readonly #answers = new Map<string, Ran>();
    readonly #configured = new Map<string, string>();
    readonly #remembered = new Map<string, string[]>();
    #unplugged = false;
    #engine = 0;
    #guest = false;
    #called = '';
    #turned: boolean | undefined;
    #declared: boolean | undefined;
    #follows = '';
    #on: System | undefined;
    #system: Booted | undefined;
    #home = '';

    constructor(name: string, of: Extension) {
        this.#name = name;
        this.#of = of;
    }

    // value: the name This Mac's first run gave it, for a machine of the proofs named This Mac: the name a call that
    // erases there is confirmed by.
    called(name: string): this {
        this.#called = name;
        return this;
    }

    // invariant: a command the machine was not told answers exit 127, as a shell does for a program it does not have.
    answer(output: string, exit: number, ...command: readonly string[]): this {
        this.#answers.set(command.join(' '), { exit, output });
        return this;
    }

    // invariant: a machine on a system answers every command by the model of its program, from the state the runs
    // before it left, and writes what it printed on its two streams, in that order; a run no case has said is an error
    // that names it, never an answer. What a proof lays is the state, never what a program prints.
    on(system: System): this {
        this.#on = system;
        this.#system = undefined;
        return this;
    }

    // value: the home of the machine, a folder of the proof: on a system, the home of its user, whose ground is the
    // files laid there by the machine's first run. A machine of the kit has none until told; the door to its files is
    // the system half's.
    homed(root: string): this {
        this.#home = root;
        this.#system = undefined;
        return this;
    }

    // invariant: an unplugged machine runs nothing: every command is an error, never an answer.
    unplug(): this {
        this.#unplugged = true;
        return this;
    }

    // value: the machine the engine runs on, as that process; a machine of the kit is one it does not run on until told.
    hosting(engine: number): this {
        this.#engine = engine;
        return this;
    }

    // value: a virtual machine a Mac runs; a machine of the kit is a computer of its own until told.
    hosted(): this {
        this.#guest = true;
        return this;
    }

    // value: the machine follows a file that names the extension under `extensions:`, on or off.
    follows(file: string, on: boolean): this {
        this.#follows = file;
        this.#declared = on;
        return this;
    }

    // value: a key of the extension's configuration, set as the environment would set it; every other key is its default.
    configure(key: string, value: string): this {
        this.#configured.set(key, value);
        return this;
    }

    readonly name = (): string => this.#name;

    readonly engine = (): number => this.#engine;

    readonly guest = (): boolean => this.#guest;

    readonly released = (): Released => new Released();

    readonly home = async (): Promise<Home> => {
        if (this.#home === '') {
            throw homeless.of(this.#name);
        }
        return await Promise.resolve(unheld(this.#name));
    };

    readonly root = async (context: Context, plan: string): Promise<Rooted> =>
        await scoped(this.#of, this.#unheld()).root(context, plan);

    readonly read = async (context: Context, folder: string, name: string): Promise<Uint8Array> => {
        this.ran.push(`read: ${folder}/${name}`);
        return await scoped(this.#of, this.#unheld()).read(context, folder, name);
    };

    readonly remove = async (context: Context, folder: string, name: string): Promise<void> => {
        this.ran.push(`remove: ${folder}/${name}`);
        await scoped(this.#of, this.#unheld()).remove(context, folder, name);
    };

    readonly installed = async (context: Context, path: string): Promise<boolean> =>
        await scoped(this.#of, this.#unheld()).installed(context, path);

    // invariant: a file the machine follows wins, then the switch turned, then the default, on unless `opt`.
    readonly turnedOn = async (): Promise<boolean> =>
        await Promise.resolve(this.#declared ?? this.#turned ?? !(this.#of.opt ?? false));

    readonly turn = async (_context: Context, on: boolean): Promise<string> => {
        if (this.#declared !== undefined) {
            return await Promise.resolve(this.#follows);
        }
        this.#turned = on;
        return await Promise.resolve('');
    };

    readonly configuration = (): Values => {
        const declared = section(this.#of);
        const resolved = resolve([declared], {
            variable: (name) =>
                [...this.#configured].find(([key]) => declared.variable(key) === name)?.[1],
        });
        return resolved.get(declared.name) ?? new Map();
    };

    readonly run = async (_context: Context, ...command: readonly string[]): Promise<Ran> => {
        if (this.#unplugged) {
            throw new Error('the machine does not answer');
        }
        const line = command.join(' ');
        this.ran.push(line);
        const system = this.#booted();
        if (system !== undefined) {
            const answer = system.run(command);
            return await Promise.resolve({
                exit: answer.exit,
                output: answer.stdout + answer.stderr,
            });
        }
        return await Promise.resolve(this.#answers.get(line) ?? { exit: 127, output: '' });
    };

    readonly entries = async (context: Context, kind: string): Promise<readonly Entry[]> => {
        const declared = (this.#of.kinds ?? []).find((one) => one.name === kind);
        return declared === undefined ? [] : await entries(context, declared, undefined);
    };

    // invariant: a history is held in memory, and bounded as the extension declared it, the way the core bounds it.
    readonly remember = async (
        _context: Context,
        history: string,
        document: string,
    ): Promise<void> => {
        const most =
            (this.#of.histories ?? []).find((one) => one.name === history)?.keeps ??
            Number.MAX_SAFE_INTEGER;
        const kept = [...(this.#remembered.get(history) ?? []), document];
        this.#remembered.set(history, kept.slice(Math.max(0, kept.length - most)));
        await Promise.resolve();
    };

    readonly history = async (_context: Context, history: string): Promise<readonly string[]> =>
        await Promise.resolve([...(this.#remembered.get(history) ?? [])]);

    // value: one command of the program an extension would be linked in, run on this machine, as a face is handed it:
    // its exit status, each document it answered as JSON, one a line, and its failure by code, subject and cause.
    async command(
        ...args: readonly string[]
    ): Promise<readonly [exit: Exit, answered: string, refused: string]> {
        const open = async (_context: Context, name: string): Promise<Handle> => {
            if (name !== this.#name) {
                throw noMachine.of(name);
            }
            return await Promise.resolve(this);
        };
        const here = async (): Promise<readonly [string, boolean]> =>
            await Promise.resolve([this.#called, this.#called !== ''] as const);
        const program = new Program({ calls: calls(this.#of, open, here), name: 'spwn' });
        return await program.told(background(), args);
    }

    // invariant: a machine on a system boots at its first run after `on` or `homed`, so a home given before or after is
    // the home of the booted system, and its ground is the files laid there by then.
    #booted(): Booted | undefined {
        if (this.#system !== undefined || this.#on === undefined) {
            return this.#system;
        }
        this.#system =
            this.#home === ''
                ? this.#on.boot()
                : this.#on.boot({ files: laid(this.#home), home: this.#home });
        return this.#system;
    }

    #unheld(): Handle {
        const name = this.#name;
        return {
            configuration: this.configuration,
            engine: this.engine,
            entries: this.entries,
            guest: this.guest,
            history: this.history,
            home: this.home,
            installed: async () => await Promise.resolve(unheld(name)),
            name: this.name,
            read: async () => await Promise.resolve(unheld(name)),
            released: this.released,
            remember: this.remember,
            remove: async () => {
                await Promise.resolve(unheld(name));
            },
            root: async () => await Promise.resolve(unheld(name)),
            run: this.run,
            turn: this.turn,
            turnedOn: this.turnedOn,
        };
    }
}

export function newMachine(name: string, of: Extension): Machine {
    return new Machine(name, of);
}
