import type { realKernel } from '@spwn/core/engine/system';
import type { Laid } from '@spwn/specs/systems/kernel';
import { refusedName } from '@spwn/specs/systems/kernel';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Kernel = ReturnType<typeof realKernel>;
export type Door = Extract<Awaited<ReturnType<Kernel['boot']['load']>>, { door: unknown }>['door'];

// value: the tree of a case laid at a folder, one name at a time, none from the root and none that climbs.
export function lay(at: string, tree: Readonly<Record<string, Laid>>): void {
    for (const [name, laid] of Object.entries(tree)) {
        const refused =
            refusedName(name) ??
            (name.includes('/') ? `${name}: laid one name at a time` : undefined);
        if (refused !== undefined) {
            throw new Error(refused);
        }
        const path = join(at, name);
        if ('file' in laid) {
            writeFileSync(path, laid.file);
        } else if ('folder' in laid) {
            mkdirSync(path);
            lay(path, laid.folder);
        } else {
            symlinkSync(laid.link, path);
        }
    }
}

// value: the door this program carries, written in a folder beside the case's and loaded by the kernel's verbs alone.
export async function loaded(kernel: Kernel, beside: string): Promise<Door> {
    const carried = await kernel.boot.carried();
    const path = join(beside, 'door');
    const written = await kernel.boot.openExclusive(path, 0o600);
    if ('errno' in carried || 'errno' in written) {
        throw new Error('the door this program carries could not be written');
    }
    await kernel.boot.write(written.value, carried.value.bytes, 0);
    const told = await kernel.boot.load(written.value, path);
    await kernel.boot.close(written.value);
    await kernel.boot.rm(path);
    if (!('door' in told)) {
        throw new Error(`the door did not load: ${JSON.stringify(told)}`);
    }
    return told.door;
}
