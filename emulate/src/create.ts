import { kitOf } from './attested.ts';
import type { Folder } from './data.ts';
import { definedProgram } from './define.ts';
import type { Extension, Program, Seed, SystemDefinition } from './define.ts';
import { Files } from './fs/files.ts';
import type { Laid } from './fs/files.ts';
import { emulatedKernel } from './kernel/kernel.ts';
import type { EmulatedKernel, ProcessOptions } from './kernel/kernel.ts';
import type { KernelName } from './kernel/numbers.ts';
import { heldBy } from './ledgers.ts';
import { Fake } from './machine.ts';
import type { Given, Ledger } from './machine.ts';
import { clean, State } from './program.ts';
import type { Fields, Slice } from './program.ts';
import { RefusedError } from './refused.ts';
import { known } from './slice.ts';
import { packageSlices, random } from './slices.ts';
import { systemOf } from './systems.ts';
import type { System } from './systems.ts';

const formatVersion = 2;

// value: a machine as JSON alone, which a restore reads back: its format, its system, each slice by its name, its
// files, and the fields no slice owns yet, each owed by the lot that makes it one (TEST-SYSTEM 2.3).

export interface Snapshot {
    readonly formatVersion: number;
    readonly fs: Pick<Fields, 'files' | 'folders' | 'modes' | 'owners'>;
    readonly slices: Readonly<Record<string, unknown>>;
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

// value: a process a program of the machine starts and keeps alive, by the program, the process's name in its model,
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

function admitted(program: Program): void {
    if (!definedProgram(program)) {
        throw new RefusedError(
            `\`${program.program}\` was not made by defineProgram: a machine takes an extension's program as the package's primitive made it, answering through the slices it declares`,
        );
    }
}

function ledgersOf(extensions: readonly Extension[]): ReadonlyMap<string, Ledger> {
    const ledgers = new Map<string, Ledger>();
    for (const extension of extensions) {
        const ledger = heldBy(extension);
        for (const program of extension.programs) {
            ledgers.set(program.program, ledger);
        }
    }
    return ledgers;
}

function standIns(programs: readonly Program[]): readonly Program[] {
    for (const program of programs) {
        admitted(program);
        if (program.declared === undefined) {
            throw new RefusedError(
                `\`${program.program}\` is neither declared nor held to ledgers: a stand-in says who declared it, and a program held to ledgers comes in by its extension`,
            );
        }
    }
    return programs;
}

function slicesOf(programs: readonly Program[]): readonly Slice<unknown>[] {
    const found = new Map<string, Slice<unknown>>(
        packageSlices.map((slice) => [slice.name, slice]),
    );
    for (const slice of programs.flatMap((each) => each.slices)) {
        if (!known(slice)) {
            throw new RefusedError(
                `the slice ${slice.name} was not made by defineState: a machine holds the slices the package's primitive made`,
            );
        }
        if (found.get(slice.name) !== undefined && found.get(slice.name) !== slice) {
            throw new RefusedError(
                `two slices are named ${slice.name}: a slice has one owner, and one definition`,
            );
        }
        found.set(slice.name, slice);
    }
    return [...found.values()].toSorted((a, b) => (a.name < b.name ? -1 : 1));
}

// value: one emulated machine of a system: it runs argv as the system's programs answer them, held to what real runs
// attested, and is taken as a snapshot, restored from one, and reset to its system and its seeds.

export class Machine {
    readonly #machine: Fake;
    readonly #seeds: readonly Seed[];
    readonly #slices: readonly Slice<unknown>[];
    readonly #system: System;

    #files: Files;

    constructor(system: System, seeds: readonly Seed[], slices: readonly Slice<unknown>[]) {
        this.#system = system;
        this.#seeds = seeds;
        this.#slices = slices;
        this.#files = Files.fresh(this.kernelName);
        for (const name of seeds.flatMap((seed) => Object.keys(seed.slices))) {
            if (!slices.some((slice) => slice.name === name)) {
                throw new RefusedError(
                    `a seed lays the slice ${name}, which no program of the machine declares`,
                );
            }
        }
        this.#machine = new Fake(system, this.laid(), true);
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

    read<T>(slice: Slice<T>): T {
        return this.#machine.state.read(slice);
    }

    snapshot(): Snapshot {
        const { state } = this.#machine;
        const { casks, files, folders, held, loginUser, modes, owners, packages } = state;
        const { signed, upgradable, workdir } = state;
        return structuredClone({
            formatVersion,
            fs: { files, folders, modes, owners },
            slices: Object.fromEntries(
                this.#slices.map((slice) => [slice.name, state.read(slice)]),
            ),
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

    // invariant: a restore takes a snapshot of this format and this system alone, every slice checked as a write is.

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
        const unknown = Object.keys(taken.slices).find(
            (name) => !this.#slices.some((slice) => slice.name === name),
        );
        if (unknown !== undefined) {
            throw new RefusedError(
                `a snapshot holds the slice ${unknown}, which this machine has not`,
            );
        }
        const state = new State({ ...taken.fs, ...taken.unsliced });
        for (const slice of this.#slices) {
            state.write(slice, taken.slices[slice.name] ?? slice.initial());
        }
        this.#machine.state = state;
    }

    // invariant: a reset lays the system's ground and every seed again, as a fresh machine of the same definition has
    // them; what the machine ran and refused stays counted.

    reset(): void {
        this.#machine.state = this.laid();
        this.#files = Files.fresh(this.kernelName);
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
        this.#files.lay(this.#files.folderAt(at, actor, 0o700), tree, actor);
    }

    // value: one process of the machine, as the kernel the system brick stands on: its files are the machine's, its
    // descriptors its own, its account the one the machine's list of users holds for its user.
    process(options: ProcessOptions): EmulatedKernel {
        return emulatedKernel(this.#files, options, {
            account: (uid) => {
                const user = this.#machine.state.users.find((each) => each.uid === uid);
                return user === undefined ? undefined : { home: user.home, name: user.name };
            },
            seed: this.read(random).seed,
        });
    }

    // invariant: a seed's file is laid under the home at its clean path, with its mode and its owner when it says them.

    private laid(): State {
        const laid = this.#seeds.flatMap((seed) => Object.entries(seed.files));
        const state = this.#system.laid({});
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
        for (const seed of this.#seeds) {
            for (const slice of this.#slices.filter((each) => each.name in seed.slices)) {
                state.write(slice, seed.slices[slice.name]);
            }
        }
        return state;
    }
}

// invariant: a machine is composed in code by its proof, from a system's definition, the programs of extensions it
// has, and its seeds; no file, variable or flag chooses it. Every machine is its own: two share nothing.

export function createMachine(definition: SystemDefinition, options: MachineOptions): Machine {
    const extensions = options.extensions ?? [];
    const held = extensions.flatMap((extension) => extension.programs);
    for (const program of held) {
        admitted(program);
    }
    const programs = [...held, ...standIns(options.programs ?? [])];
    const system = systemOf(definition)
        .heldTo(kitOf(options.data))
        .extended(
            programs,
            programs
                .filter((each) => each.path[definition.name] !== undefined)
                .map((each) => each.program),
            ledgersOf(extensions),
        );
    return new Machine(system, options.seeds ?? [], slicesOf(programs));
}
