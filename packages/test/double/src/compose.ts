import { holdingOf } from './attested.ts';
import type { Folder } from './data.ts';
import type { Extension, Program, Seed, SystemDefinition } from './define.ts';
import { Files } from './fs/files.ts';
import type { Laid } from './fs/inodes.ts';
import { emulatedKernel } from './kernel/kernel.ts';
import type { EmulatedKernel } from './kernel/kernel.ts';
import type { KernelName } from './kernel/numbers.ts';
import type { ProcessOptions } from './kernel/process.ts';
import { Computer } from './machine.ts';
import type { Given } from './machine.ts';
import { Sockets } from './processes/sockets.ts';
import { Processes } from './processes/table.ts';
import { clean, Condition } from './program.ts';
import type { Fields, State } from './program.ts';
import { admitted, ledgersOf, standIns, statesOf } from './programs.ts';
import { RefusedError } from './refused.ts';
import { random } from './states.ts';
import { systemOf } from './systems.ts';
import type { System } from './systems.ts';

const formatVersion = 2;

// value: a machine as JSON alone, which a restore reads back: its format, its system, each state by its name, its
// files, and the fields no state owns yet, each owed by the lot that makes it one (TEST-SYSTEM 2.3).

export interface Snapshot {
    readonly formatVersion: number;
    readonly fs: Pick<Fields, 'files' | 'folders' | 'modes' | 'owners'>;
    readonly states: Readonly<Record<string, unknown>>;
    readonly system: string;
    readonly unsliced: Pick<
        Fields,
        'casks' | 'held' | 'loginUser' | 'packages' | 'signed' | 'upgradable' | 'workdir'
    >;
}

// value: one run a machine answers: its argv, what it reads on its input, and who runs it, its user unless it says
// root, which is the run behind `sudo -n`.

export interface Run {
    readonly argv: readonly string[];
    readonly caller?: 'root' | 'user';
    readonly stdin?: string;
}

// value: a process a program of the machine starts and keeps alive, by the program, the process's name in its double,
// and its variables.

export interface Serve {
    readonly env?: Readonly<Record<string, string>>;
    readonly process: string;
    readonly program: string;
}

// value: what a machine is made with: the package's data its caller read and handed in, which the package's programs
// are held to; the extensions whose programs it has beside the system's, each held to its own ledgers; the stand-ins a
// proof declared; and the seeds it lays.

export interface MachineOptions {
    readonly data: Folder;
    readonly extensions?: readonly Extension[];
    readonly programs?: readonly Program[];
    readonly seeds?: readonly Seed[];
}

// value: one emulated machine of a system: it runs argv as the system's programs answer them, held to what real runs
// attested, and is taken as a snapshot, restored from one, and reset to its system and its seeds.

export class Machine {
    readonly #machine: Computer;
    readonly #seeds: readonly Seed[];
    readonly #states: readonly State<unknown>[];
    readonly #system: System;

    #files: Files;
    #processes: Processes | undefined;
    #sockets = new Sockets();

    constructor(system: System, seeds: readonly Seed[], states: readonly State<unknown>[]) {
        this.#system = system;
        this.#seeds = seeds;
        this.#states = states;
        this.#files = Files.fresh(this.kernelName);
        for (const name of seeds.flatMap((seed) => Object.keys(seed.states))) {
            if (!states.some((state) => state.name === name)) {
                throw new RefusedError(
                    `a seed lays the state ${name}, which no program of the machine declares`,
                );
            }
        }
        this.#machine = new Computer(system, this.laid(), true);
    }

    get declared(): readonly string[] {
        return this.#machine.declared;
    }

    get unattested(): readonly string[] {
        return this.#machine.unattested;
    }

    run(given: Run): Given {
        const argv = given.caller === 'root' ? ['sudo', '-n', ...given.argv] : given.argv;
        return this.#machine.run(argv, given.stdin ?? '');
    }

    serve(given: Serve): void {
        this.#machine.serve(given.program, given.process, given.env ?? {});
    }

    settle(): void {
        this.#machine.settle();
    }

    read<T>(state: State<T>): T {
        return this.#machine.state.read(state);
    }

    snapshot(): Snapshot {
        const { state } = this.#machine;
        const { casks, files, folders, held, loginUser, modes, owners, packages } = state;
        const { signed, upgradable, workdir } = state;
        return structuredClone({
            formatVersion,
            fs: { files, folders, modes, owners },
            states: Object.fromEntries(this.#states.map((each) => [each.name, state.read(each)])),
            system: this.#system.name,
            unsliced: {
                casks,
                held,
                loginUser,
                packages,
                signed,
                upgradable,
                workdir,
            },
        });
    }

    // invariant: a restore takes a snapshot of this format and this system alone, every state checked as a write is.

    restore(snapshot: Snapshot): void {
        const taken = structuredClone(snapshot);
        if (taken.formatVersion !== formatVersion) {
            throw new RefusedError(
                `a snapshot of format ${taken.formatVersion} is refused: this package reads format ${formatVersion}`,
            );
        }
        if (taken.system !== this.#system.name) {
            throw new RefusedError(
                `a snapshot of ${taken.system} restores a machine of ${taken.system}, and this one is ${this.#system.name}`,
            );
        }
        const unknown = Object.keys(taken.states).find(
            (name) => !this.#states.some((state) => state.name === name),
        );
        if (unknown !== undefined) {
            throw new RefusedError(
                `a snapshot holds the state ${unknown}, which this machine has not`,
            );
        }
        const state = new Condition({ ...taken.fs, ...taken.unsliced });
        for (const each of this.#states) {
            state.write(each, taken.states[each.name] ?? each.initial());
        }
        this.#machine.state = state;
    }

    // invariant: a reset lays the system's ground and every seed again, as a fresh machine of the same definition has
    // them; what the machine ran and refused stays counted.

    reset(): void {
        this.#machine.state = this.laid();
        this.#files = Files.fresh(this.kernelName);
        this.#processes = undefined;
        this.#sockets = new Sockets();
    }

    // value: the kernel the machine's system speaks for: Darwin on macOS, Linux otherwise.
    get kernelName(): KernelName {
        return this.#system.name === 'macos' ? 'darwin' : 'linux';
    }

    // invariant: a tree is laid in the machine's files at a folder from the root, every folder on the way made for root
    // where none is and the last one the owner's at 0700 unless it is there; what it holds is the owner's.
    lay(at: string, tree: Readonly<Record<string, Laid>>, owner: ProcessOptions): void {
        const gid = owner.gid ?? owner.uid;
        const actor = {
            gid,
            groups: owner.groups ?? [gid],
            uid: owner.uid,
            umask: owner.umask ?? 0o022,
        };
        this.#files.owned(owner.uid);
        this.#files.lay(this.#files.folderAt(at, actor, 0o700), tree, actor);
    }

    // value: one process of the machine, as the kernel the system brick stands on: its files are the machine's, its
    // descriptors its own, its account the one the machine's list of users holds for its user.
    process(options: ProcessOptions): EmulatedKernel {
        this.#files.owned(options.uid);
        return emulatedKernel(this.#files, options, {
            account: (uid) => {
                const user = this.#machine.state.users.find((each) => each.uid === uid);
                return user === undefined ? undefined : { home: user.home, name: user.name };
            },
            processes: this.#running(),
            seed: this.read(random).seed,
            sockets: this.#sockets,
        });
    }

    // value: host I/O a run hands the machine, counted while in flight: the machine's time refuses to jump meanwhile.
    async hosted<Value>(work: Promise<Value>): Promise<Value> {
        return await this.#running().scheduler.hosted(work);
    }

    #running(): Processes {
        this.#processes ??= new Processes(this.read(random).seed, {
            move: (at) => {
                this.#files.state.clock = Math.max(this.#files.state.clock, at);
            },
            now: () => this.#files.state.clock,
        });
        return this.#processes;
    }

    // value: the branches the machine's process verbs answered by, since it was made or last reset.
    get processBranches(): readonly string[] {
        return [...(this.#processes?.branches ?? [])].toSorted();
    }

    // invariant: a seed's file is laid under the home at its clean path, with its mode and its owner when it says them;
    // the home is the one the seeds' states leave, so a seed that names its user's home lays its files there.

    private laid(): Condition {
        const laid = this.#seeds.flatMap((seed) => Object.entries(seed.files));
        const state = this.#system.laid({});
        for (const seed of this.#seeds) {
            for (const kept of this.#states.filter((each) => each.name in seed.states)) {
                state.write(kept, seed.states[kept.name]);
            }
        }
        for (const [file, given] of laid) {
            const at = clean(`${state.home}/${file}`);
            state.files[at] = typeof given === 'string' ? given : given.content;
            if (typeof given !== 'string' && given.mode !== undefined) {
                state.modes[at] = given.mode;
            }
            if (typeof given !== 'string' && given.owner !== undefined) {
                state.owners[at] = given.owner;
            }
        }
        return state;
    }
}

// invariant: a machine is composed in code by its proof, from a system's definition, the programs of extensions it
// has, and its seeds; no file, variable or flag chooses it. Every machine is its own: two share nothing.

export function composeMachine(definition: SystemDefinition, options: MachineOptions): Machine {
    const extensions = options.extensions ?? [];
    const held = extensions.flatMap((extension) => extension.programs);
    for (const program of held) {
        admitted(program);
    }
    const programs = [...held, ...standIns(options.programs ?? [])];
    const system = systemOf(definition)
        .heldTo(holdingOf(options.data))
        .extended(
            programs,
            programs
                .filter((each) => each.path[definition.name] !== undefined)
                .map((each) => each.program),
            ledgersOf(extensions),
        );
    return new Machine(system, options.seeds ?? [], statesOf(programs));
}
