import { formerSection } from '@spwn/core/engine/engine/contract/preferences';
import type { realKernel } from '@spwn/core/engine/system';
import { preferences } from '@spwn/core/kernel/configuration/place';
import { plain } from '@spwn/core/kernel/schema/schema';
import { basename, dirname, join } from 'node:path';

type Kernel = Pick<ReturnType<typeof realKernel>, 'boot' | 'named'>;

// value: whose preferences are read: the home, empty for none, the kernel that reads it, and the user it must be of.
export type Own = { readonly home: string; readonly kernel: Kernel; readonly uid: number };

// value: the most bytes a file is read at, as the engine reads the preferences.
const most = 1_048_576;

// invariant: a file is read by a descriptor opened on it with no link followed, a plain file alone, and never past its
// bound.
async function readIn(
    kernel: Kernel,
    folder: string,
    name: string,
): Promise<{ readonly bytes: Uint8Array; readonly owner: number }> {
    const path = join(folder, name);
    const opened = await kernel.boot.openFile(path);
    if (!('value' in opened)) {
        const said = kernel.named(opened.errno);
        throw new Error(`${path}: ${said}`);
    }
    try {
        const described = await kernel.boot.fstat(opened.value);
        if (!('value' in described) || described.value.kind !== 'file') {
            throw new Error(`${path} is no plain file`);
        }
        const chunks: Uint8Array[] = [];
        let total = 0;
        for (;;) {
            const chunk = await kernel.boot.read(opened.value, most + 1 - total);
            if (!('value' in chunk)) {
                throw new Error(`${path}: ${kernel.named(chunk.errno)}`);
            }
            if (chunk.value.length === 0) {
                break;
            }
            chunks.push(chunk.value);
            total += chunk.value.length;
            if (total > most) {
                throw new Error(`${path} is longer than ${String(most)} bytes`);
            }
        }
        return { bytes: Buffer.concat(chunks), owner: described.value.uid };
    } finally {
        await kernel.boot.close(opened.value);
    }
}

// value: a file of the owner's as it is read through the link that stands there if one does, none when it cannot be
// found, or when the link or the file is another user's.
async function ownIn({ home, kernel, uid }: Own, name: string): Promise<Uint8Array | undefined> {
    const path = join(home, name);
    const [there, real] = [await kernel.boot.lstat(path), await kernel.boot.realpath(path)];
    if (!('value' in there) || there.value.uid !== uid || !('value' in real)) {
        return undefined;
    }
    const { bytes, owner } = await readIn(kernel, dirname(real.value), basename(real.value));
    return owner === uid ? bytes : undefined;
}

// invariant: a program Spwn starts for the owner is named by preferences of their own under their home, kept there or
// linked from there, and nowhere else. Preferences that are not there, cannot be read or hold no text for it
// name none, so the file that is broken can still be opened and corrected.
export async function preferred(own: Own, key: string): Promise<string> {
    if (own.home === '') {
        return '';
    }
    try {
        const bytes = await ownIn(own, preferences());
        const said = bytes === undefined ? undefined : plain(bytes);
        const program: unknown = said instanceof Map ? said.get(key) : undefined;
        return typeof program === 'string' ? program.trim() : '';
    } catch {
        return '';
    }
}

// value: whether the configuration of a folder names a program for the command line to run, as v0.1.0 read it: it is
// never run, and the owner is told so. A file that cannot be read names none.
export async function strayed(kernel: Kernel, folder: string, key: string): Promise<boolean> {
    try {
        const { bytes } = await readIn(kernel, folder, 'configuration.yaml');
        const said = plain(bytes);
        const programs: unknown = said instanceof Map ? said.get(formerSection) : undefined;
        return programs instanceof Map && programs.has(key);
    } catch {
        return false;
    }
}

// value: the text of the owner's preferences, through the link that stands there if one does, empty when nothing does,
// none when it cannot be read.
export async function written({ home, kernel }: Own): Promise<string | undefined> {
    const real = await kernel.boot.realpath(join(home, preferences()));
    if (!('value' in real)) {
        return kernel.named(real.errno) === 'ENOENT' ? '' : undefined;
    }
    try {
        const { bytes } = await readIn(kernel, dirname(real.value), basename(real.value));
        return new TextDecoder().decode(bytes);
    } catch {
        return undefined;
    }
}
