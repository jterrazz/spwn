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

// value: a machine held in memory, for the specs of an extension: it answers the commands it was told and shelves
// the entries the extension ships. `ran` is every command asked of it, in order.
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

    readonly home = async (): Promise<Home> => await Promise.reject(homeless.of(this.#name));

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
