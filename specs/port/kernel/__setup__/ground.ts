import type { realKernel } from '@spwn/core/engine/system';
import type { Laid } from '@spwn/specs/systems/kernel';
import { refusedName } from '@spwn/specs/systems/kernel';
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export type Kernel = ReturnType<typeof realKernel>;
export type Door = Extract<Awaited<ReturnType<Kernel['boot']['load']>>, { door: unknown }>['door'];

// invariant: a link a case lays names a text that stays in the case's folder, never one from the root and never one
// that climbs out of it, so that a link followed by mistake reaches nothing of the host.
function kept(root: string, path: string, text: string): string | undefined {
    if (text.startsWith('/')) {
        return `${text}: a link from the root, refused before the kernel`;
    }
    const reached = resolve(dirname(path), text);
    return reached === root || reached.startsWith(`${root}/`)
        ? undefined
        : `${text}: a link out of the case's folder, refused before the kernel`;
}

// value: the tree of a case laid at a folder, one name at a time, none from the root and none that climbs; a pipe made
// by the system's own `mkfifo`, and a mode set once what a folder holds is laid.
export function lay(at: string, tree: Readonly<Record<string, Laid>>, root = at): void {
    for (const [name, laid] of Object.entries(tree)) {
        const path = join(at, name);
        const refused = refusedAt(root, path, name, laid);
        if (refused !== undefined) {
            throw new Error(refused);
        }
        if ('link' in laid) {
            symlinkSync(laid.link, path);
            continue;
        }
        made(path, name, laid, root);
        if (laid.mode !== undefined) {
            chmodSync(path, laid.mode);
        }
    }
}

function refusedAt(root: string, path: string, name: string, laid: Laid): string | undefined {
    return (
        refusedName(name) ??
        (name.includes('/') ? `${name}: laid one name at a time` : undefined) ??
        ('link' in laid ? kept(root, path, laid.link) : undefined)
    );
}

function made(
    path: string,
    name: string,
    laid: Exclude<Laid, { readonly link: string }>,
    root: string,
): void {
    if ('file' in laid) {
        writeFileSync(path, laid.file);
    } else if ('folder' in laid) {
        mkdirSync(path);
        lay(path, laid.folder, root);
    } else if (Bun.spawnSync(['mkfifo', path]).exitCode !== 0) {
        throw new Error(`${name}: the pipe could not be made`);
    }
}

// value: the door a kernel carries, written in a folder beside the case's and loaded by the kernel's verbs alone.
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
