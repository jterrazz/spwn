import { realKernel } from '@spwn/core/engine/system';
import type { KernelCase } from '@spwn/specs/systems/kernel';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';

import { apart, listed } from '../../__setup__/apart.ts';
import { lay, loaded } from '../../__setup__/ground.ts';
import { hostSystem, runOn } from '../../__setup__/run.ts';

const ending = (code: number): never => {
    throw new Error(`a kernel case asked the process to end with ${String(code)}`);
};

// value: a case run in this process on the real kernel, in a temporary folder of its own, short as a socket's path
// must be: every disagreement between the case and the real answer, the first first; none when the kernel answered as
// the case says.
export async function runKernelCaseHere(laid: KernelCase): Promise<readonly string[]> {
    const root = realpathSync(mkdtempSync('/tmp/spwn-c-'));
    const beside = realpathSync(mkdtempSync('/tmp/spwn-d-'));
    const kernel = realKernel(ending);
    try {
        lay(root, laid.tree);
        const door = await loaded(kernel, beside);
        const held = await kernel.boot.openFolder(root);
        const words = { $root: root, ...listed() };
        return await runOn(
            {
                door,
                held: 'value' in held ? held.value : -1,
                kernel,
                root,
                system: hostSystem,
                words,
            },
            laid,
        );
    } finally {
        Bun.spawnSync(['chmod', '-R', 'u+rwx', root]);
        rmSync(root, { force: true, recursive: true });
        rmSync(beside, { force: true, recursive: true });
    }
}

// value: a case run on the real kernel, in a process of its own, the program `alone` names, when the case says the
// environment it runs in.
export async function runKernelCase(laid: KernelCase, alone: string): Promise<readonly string[]> {
    return laid.environment === undefined
        ? await runKernelCaseHere(laid)
        : await apart(laid, laid.environment, alone);
}
