import { holdingOf } from './attested.ts';
import type { Folder } from './data.ts';
import type { Computer } from './machine.ts';
import type { Answer } from './program.ts';
import { macOS as bareMacOS, ubuntu as bareUbuntu } from './systems.ts';
import type { System } from './systems.ts';

export { grounds } from './systems.ts';

// value: one booted machine as a proof reads it, closed over the machine: where its user's home is, what a program of it
// answers to a run, what each program reads of it, and a copy of its files by their path. A run no case proved is
// refused, and nothing it holds can be written through it.
export interface HeldMachine {
    readonly files: () => Record<string, string>;
    readonly home: string;
    readonly observe: () => Record<string, string[]>;
    readonly run: (argv: readonly string[]) => Answer;
}

// value: one system as a proof reads it, closed over a system held to the package's data: its name, whether it has the
// programs a step runs, and a machine booted on a ground, the files laid under its home. The attestation it is held to
// is no part of it.
export interface HeldSystem {
    readonly boot: (ground?: Readonly<Record<string, string>>) => HeldMachine;
    readonly has: (needs: readonly string[]) => boolean;
    readonly name: string;
}

// value: the systems a proof boots, their answers held to what the package's data, handed in, says real runs attested.

export function ubuntu(data: Folder): System {
    return bareUbuntu().heldTo(holdingOf(data));
}

export function macOS(data: Folder): System {
    return bareMacOS().heldTo(holdingOf(data));
}

function machineOf(machine: Computer): HeldMachine {
    return Object.freeze({
        files: () => ({ ...machine.state.files }),
        get home() {
            return machine.state.home;
        },
        observe: () => machine.observe(),
        run: (argv: readonly string[]) => machine.run(argv),
    });
}

function viewOf(system: System): HeldSystem {
    return Object.freeze({
        boot: (ground?: Readonly<Record<string, string>>) => machineOf(system.boot(ground)),
        has: (needs: readonly string[]) => system.has(needs),
        name: system.name,
    });
}

// invariant: every system a proof boots, the order it runs them in: Ubuntu, then the Mac. A proof is handed views closed
// over them, never a system: its attestation, its declarations and its ledgers are the package's to hold.

export function systems(data: Folder): readonly HeldSystem[] {
    return [viewOf(ubuntu(data)), viewOf(macOS(data))];
}
