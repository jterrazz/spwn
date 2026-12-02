import type { ProcessOptions } from '@spwn/emulate';
import type { KernelSystem } from '@spwn/specs/systems/kernel';

import { caseRoot, machineOf } from './emulated.ts';
import { loaded } from './ground.ts';
import { mutated } from './life-mutants.ts';
import type { Mutant } from './life-mutants.ts';
import { lived } from './lived.ts';
import type { Lives } from './lived.ts';
import type { LifeStep } from './lives.ts';
import { laidScript } from './streams.ts';

// value: how a drawn sequence of processes is run on an emulated kernel: as whom, at which folder, with which mutant,
// and how long a child is waited for before it is said never to end.
export interface EmulatedLife {
    readonly mutant?: Mutant;
    readonly owner?: ProcessOptions;
    readonly patience?: number;
    readonly root?: string;
}

// value: a drawn sequence of processes and sockets run on a fresh machine of a system, at a folder laid for its
// owner, and the branches its process verbs answered by.
export async function livedEmulated(
    system: KernelSystem,
    steps: readonly LifeStep[],
    how: EmulatedLife = {},
): Promise<{ readonly branches: readonly string[]; readonly lives: Lives }> {
    const machine = machineOf(system);
    const root = how.root ?? caseRoot(system);
    const owner = how.owner ?? { gid: 20, uid: 501, umask: 0o022 };
    machine.lay(root, { laid: { file: laidScript, mode: 0o755 } }, owner);
    machine.lay(`${root}-door`, {}, owner);
    const kernel = machine.process(owner);
    const door = await loaded(kernel, `${root}-door`);
    const held = await kernel.boot.openFolder(root);
    if ('errno' in held) {
        throw new Error(`the run's folder cannot be held: ${kernel.named(held.errno)}`);
    }
    const ground = how.mutant === undefined ? { door, kernel } : mutated(kernel, door, how.mutant);
    const lives = await lived(
        {
            ...ground,
            held: held.value,
            root,
            ...(how.patience === undefined ? {} : { patience: how.patience }),
        },
        steps,
    );
    await kernel.boot.close(held.value);
    return { branches: machine.processBranches, lives };
}
