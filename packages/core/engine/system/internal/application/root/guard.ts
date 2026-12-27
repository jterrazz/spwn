import { createHash } from 'node:crypto';

import { failed } from '../../../contract/errors.ts';
import type { Kernel } from '../../../contract/kernel.ts';
import type { Guard } from '../../../contract/root.ts';
import { resolved } from '../resolved.ts';
import { guardIn } from './steps.ts';

// value: the sha256 of a file read whole through the kernel, nothing when it cannot be read.
async function digestOf(kernel: Kernel, path: string): Promise<string | undefined> {
    const opened = await kernel.boot.openFile(path);
    if ('errno' in opened) {
        return undefined;
    }
    const hash = createHash('sha256');
    try {
        for (;;) {
            const read = await kernel.boot.read(opened.value, 65_536);
            if ('errno' in read) {
                return undefined;
            }
            if (read.value.length === 0) {
                return hash.digest('hex');
            }
            hash.update(read.value);
        }
    } finally {
        await kernel.boot.close(opened.value);
    }
}

// value: the guard beside the program this process runs from: in the folder of that program with every link of the
// path resolved, so a link to the program moves nothing; its bytes held to the digest the build fixed, which none
// matches when the build fixed none; a step's program resolved from the root over the kernel.
export async function guardOf(kernel: Kernel, digest: string): Promise<Guard> {
    const { executable } = kernel.self;
    const real = await kernel.boot.realpath(executable);
    if ('errno' in real) {
        throw failed.because(executable, kernel.named(real.errno));
    }
    const path = guardIn(real.value.slice(0, real.value.lastIndexOf('/')) || '/');
    return {
        checked: async () => digest !== '' && (await digestOf(kernel, path)) === digest,
        path,
        resolved: async (command) => await resolved(kernel, command),
    };
}
