import { realKernel } from '@spwn/core/engine/system';
import { chmodSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';

import { machineOf } from './emulated.ts';
import { loaded } from './ground.ts';
import type { Door, Kernel } from './ground.ts';
import { parted, replayed } from './replay.ts';
import { hostSystem } from './run.ts';
import type { Told } from './said.ts';
import type { Step } from './steps.ts';

// value: the longest sequence one seed draws in the gate.
export const longest = 32;

const ending = (code: number): never => {
    throw new Error(`the kernel fuzz asked the process to end with ${String(code)}`);
};

// value: the real kernel of this process, its door loaded once from a folder of its own.
export type Real = { readonly door: Door; readonly kernel: Kernel };

export async function realOnce(): Promise<Real> {
    const kernel = realKernel(ending);
    const beside = realpathSync(mkdtempSync('/tmp/spwn-d-'));
    try {
        return { door: await loaded(kernel, beside), kernel };
    } finally {
        rmSync(beside, { force: true, recursive: true });
    }
}

// value: who this process is: its user, group, groups and mask, which the emulated process is made as.
function self(): { gid: number; groups: number[]; uid: number; umask: number } {
    const umask = process.umask(0o022);
    process.umask(umask);
    return {
        gid: process.getgid?.() ?? 0,
        groups: process.getgroups?.() ?? [],
        uid: process.getuid?.() ?? 0,
        umask,
    };
}

async function onReal(real: Real, steps: readonly Step[]): Promise<Told> {
    const root = realpathSync(mkdtempSync('/tmp/spwn-f-'));
    try {
        return await replayed(real.kernel, real.door, root, steps);
    } finally {
        Bun.spawnSync(['chmod', '-R', 'u+rwx', root]);
        chmodSync(root, 0o700);
        rmSync(root, { force: true, recursive: true });
    }
}

// value: the same sequence on the emulated kernel of this host's system, at a folder of the same path, made as this
// process is, so that every answer a path or a user is said in is the same.
async function onEmulated(steps: readonly Step[], root: string): Promise<Told> {
    const machine = machineOf(hostSystem);
    const owner = self();
    machine.lay(root, {}, owner);
    machine.lay(`${root}-door`, {}, owner);
    const kernel: Kernel = machine.process(owner);
    const door = await loaded(kernel, `${root}-door`);
    return await replayed(kernel, door, root, steps);
}

// value: where a sequence parts between the two kernels, run each at a fresh folder; nothing when they agree.
export async function differs(real: Real, steps: readonly Step[]): Promise<string | undefined> {
    const told = await onReal(real, steps);
    const root = realpathSync('/tmp');
    const emulated = await onEmulated(steps, `${root}/spwn-f-emulated`);
    return parted(told, emulated, steps);
}

// invariant: a parting sequence is shrunk before it is said, within a bound: each step, from the last, is dropped when
// the two kernels still part without it, so what is printed is the few steps that make the difference.
export async function shrunk(real: Real, steps: readonly Step[]): Promise<readonly Step[]> {
    let kept = [...steps];
    for (let at = kept.length - 1; at >= 0; at -= 1) {
        const without = kept.filter((_step, index) => index !== at);
        if ((await differs(real, without)) !== undefined) {
            kept = without;
        }
    }
    return kept;
}

// value: the seeds of a run: the gate's, from the first, or as many as a long run asks for.
export function seedsOf(first: number, count: number): readonly number[] {
    return Array.from({ length: count }, (_each, at) => first + at);
}
