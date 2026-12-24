import type { Extension } from '../../../../extension/extension.ts';
import type { Entry, Machine as Handle, Home, Ran, Rooted } from '../../../../extension/machine.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { Program } from '../../../../kernel/command/command.ts';
import { resolve } from '../../../../kernel/configuration/configuration.ts';
import type { Values } from '../../../../kernel/configuration/configuration.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Exit } from '../../../../kernel/failure/failure.ts';
import { calls, entries, homeless, noMachine, scoped, section } from '../../../host/host.ts';
import type { RootPort } from '../../../system/contract/root.ts';
import { doorOf, heldAt, laid, mark, roleOnly } from './home.ts';
import type { Laid } from './home.ts';
import { admitting, reaching } from './root.ts';
import { servedLine } from './served.ts';
import { spoken, writtenDown } from './spoken.ts';
import { Turning } from './turning.ts';

// value: what a run of a system's machine answers: its exit status and what it printed on its two streams.
export interface Answered {
    readonly exit: number;
    readonly stderr: string;
    readonly stdout: string;
}

// value: a home a machine boots with: the folder its user has as home and runs in, and the files laid there, each by
// its path below it, with the mode and the owner the disk gave it.
export interface Ground {
    readonly files: Readonly<Record<string, Laid>>;
    readonly home: string;
    readonly workdir: string;
}

// value: a system a machine of the harness runs on: its name, and a fresh machine of it booted with a ground, or with
// the system's own home when none is given; a booted machine answers each run by the models of its programs.
export interface System {
    readonly boot: (ground?: Ground) => { readonly run: (argv: readonly string[]) => Answered };
    readonly name: string;
}

type Booted = ReturnType<System['boot']>;

// value: a machine in memory answers as told or by its system's models, shelves entries and records each command.
export class Machine implements Handle {
    readonly ran: string[] = [];
    commandContext?: Context;
    readonly #name: string;
    readonly #of: Extension;
    readonly #answers = new Map<string, Ran>();
    readonly #configured = new Map<string, string>();
    readonly #remembered = new Map<string, string[]>();
    #unplugged: Error | undefined;
    #engine = 0;
    #guest = false;
    readonly #says: string;
    #called = '';
    readonly turning = new Turning();
    #on: System | undefined;
    #system: Booted | undefined;
    #home = '';
    #installed: readonly string[] = [];
    #fails: Error | undefined;
    #port: RootPort | undefined;

    constructor(name: string, of: Extension, says = '') {
        this.#name = name;
        this.#of = of;
        this.#says = says;
    }

    // value: the name This Mac's first run gave it, by which a call that erases there is confirmed.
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

    // value: the home of the machine, a real folder of the proof held by the door of This Mac, so a link and a file of
    // two names are what they are on a disk, and on a system the home of its user and the folder its runs start in; and
    // the programs installed at those paths. A machine of the kit has none until told, and is then one the engine
    // holds no door to.
    homed(root: string, ...installed: readonly string[]): this {
        this.#home = root;
        this.#installed = installed;
        this.#system = undefined;
        return this;
    }

    // value: a home that reads as `homed` does and fails every change with why, as a disk gone midway does.
    homedFailing(root: string, why: Error): this {
        this.#home = root;
        this.#fails = why;
        this.#system = undefined;
        return this;
    }

    // value: the machine's one port of root writes each step asked, command run and end on its line, and answers `exit`;
    // with none told, the port is a host's while no face draws its question: it refuses every plan.
    admitting(exit: number): this {
        this.#port = admitting(this.ran, exit);
        return this;
    }

    // invariant: an unplugged machine runs nothing: every command is an error, never an answer; `why` when it is said.
    unplug(why = new Error('the machine does not answer')): this {
        this.#unplugged = why;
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
        this.turning.file = { on, path: file };
        return this;
    }

    // value: a choice its owner made for every machine, which the switch of this one stands over.
    chosenEverywhere(on: boolean): this {
        this.turning.everywhere = on;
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
    readonly now = (): string => '1970-01-01T00:00:00.000Z';

    readonly facts: Handle['facts'] = () => ({ ...roleOnly(this.#guest), system: this.#says });
    readonly address = async (context: Context, machine: string): Promise<string> =>
        await scoped(this.#of, this.#door()).address(context, machine);

    readonly home = async (): Promise<Home> => {
        if (this.#home === '') {
            throw homeless.of(this.#name);
        }
        return await heldAt(this.#name, this.#home, this.#fails);
    };

    // invariant: a plan reaches the port as the core hands it, scoped by what the extension declares.
    readonly root = async (context: Context, plan: string): Promise<Rooted> =>
        await scoped(this.#of, reaching(this, this.#of, this.#port)).root(context, plan);

    // invariant: a file of the home is reached as the core hands it, scoped by what the extension declares, through the
    // real door of files.
    readonly read = async (context: Context, folder: string, name: string): Promise<Uint8Array> => {
        this.ran.push(`read: ${folder}/${name}`);
        return await scoped(this.#of, this.#door()).read(context, folder, name);
    };

    readonly remove = async (context: Context, folder: string, name: string): Promise<void> => {
        this.ran.push(`remove: ${folder}/${name}`);
        await scoped(this.#of, this.#door()).remove(context, folder, name);
    };

    readonly installed = async (context: Context, path: string): Promise<boolean> =>
        await scoped(this.#of, this.#door()).installed(context, path);

    readonly installedEach: Handle['installedEach'] = async (context, paths) => {
        this.ran.push(`installed: ${String(paths.length)}`);
        return await scoped(this.#of, this.#door()).installedEach(context, paths);
    };

    readonly readEach: Handle['readEach'] = async (context, folder, names) => {
        this.ran.push(`read: ${folder}: ${String(names.length)}`);
        return await scoped(this.#of, this.#door()).readEach(context, folder, names);
    };

    readonly turnedOn = async (): Promise<boolean> => await this.turning.on(this.#of.opt);

    readonly fileNaming = async (): Promise<string> => await this.turning.naming();

    readonly turnedHere = async (): Promise<boolean> => await this.turning.here();
    readonly upheld: Handle['upheld'] = async (_, keep) =>
        await this.turning.upheld(this.#of.opt, keep);

    readonly turn: Handle['turn'] = async (_, on) => await this.turning.turn(on);

    readonly configuration = (): Values => {
        const declared = section(this.#of);
        const resolved = resolve([declared], {
            variable: (name) =>
                [...this.#configured].find(([key]) => declared.variable(key) === name)?.[1],
        });
        return resolved.get(declared.name) ?? new Map();
    };

    readonly run = async (_context: Context, ...given: readonly string[]): Promise<Ran> => {
        const command = spoken(given).argv;
        if (this.#unplugged !== undefined) {
            throw this.#unplugged;
        }
        const line = command.join(' ');
        this.ran.push(line);
        const system = this.#booted();
        if (system !== undefined) {
            const answer = system.run(command);
            return { exit: answer.exit, output: answer.stdout + answer.stderr };
        }
        return await Promise.resolve(this.#answers.get(line) ?? { exit: 127, output: '' });
    };
    readonly mark = mark;
    readonly runGiven: Handle['runGiven'] = async (context, input, ...given) =>
        await this.run(context, ...writtenDown(given, input));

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
        const program = new Program({ calls: this.#calls(), name: 'spwn' });
        return await program.told(this.commandContext ?? background(), args);
    }

    // value: one line a face asks of the engine, its target, yes and name typed beside its input, served by the wire.
    async served(asked: Readonly<Record<string, unknown>>): Promise<string> {
        return await servedLine(this.#calls(), asked);
    }

    #calls(): readonly Handler[] {
        const open = async (_context: Context, name: string): Promise<Handle> => {
            if (name !== this.#name) {
                throw noMachine.of(name);
            }
            return await Promise.resolve(this);
        };
        const here = async (): Promise<readonly [string, boolean]> =>
            await Promise.resolve([this.#called, this.#called !== ''] as const);
        return calls(this.#of, open, here);
    }

    // invariant: a machine on a system boots at its first run after `on` or `homed`, so a home given before or after is
    // the home of the booted system, which runs in it, and its ground is the files laid there by then.
    #booted(): Booted | undefined {
        if (this.#system !== undefined || this.#on === undefined) {
            return this.#system;
        }
        this.#system =
            this.#home === ''
                ? this.#on.boot()
                : this.#on.boot({ files: laid(this.#home), home: this.#home, workdir: this.#home });
        return this.#system;
    }

    #door(): Handle {
        return doorOf(this, {
            fails: this.#fails,
            home: this.#home,
            installed: this.#installed,
            name: this.#name,
        });
    }
}

// value: a machine of the kit whose facts name the system it says, as the engine read it; none unless told.
export function newMachine(name: string, of: Extension, says = ''): Machine {
    return new Machine(name, of, says);
}
