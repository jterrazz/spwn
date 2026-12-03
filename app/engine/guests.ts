import type { Guest } from '@spwn/core';
import { version } from '@spwn/core/kernel/configuration/place';
import { createHash } from 'node:crypto';

const summed = '.sha256';
const packed = '.program.zst';
const decoder = new TextDecoder();

// value: a file the build embedded in the program: its name, and its bytes when read.
export type Embedded = { readonly bytes: () => Promise<Uint8Array>; readonly name: string };

// value: `<os>-<arch>`, a name with one dash between two words that are not empty.
function systemOf(name: string): undefined | { readonly arch: string; readonly os: string } {
    const at = name.indexOf('-');
    const os = name.slice(0, at);
    const arch = name.slice(at + 1);
    return at === -1 || os === '' || arch === '' || arch.includes('-') ? undefined : { arch, os };
}

// invariant: a guest's program is shipped only beside the sum the build recorded for it, and only when its bytes
// hold to that sum: a program with no sum, one whose sum differs, and a name that is not `<os>-<arch>` are left out,
// so a half-built or swapped program is never written into a machine. A build of the sources ships none.
export function guests(folder: ReadonlyMap<string, Uint8Array>): readonly Guest[] {
    const shippedOnes: Guest[] = [];
    for (const name of [...folder.keys()].toSorted()) {
        const system = systemOf(name);
        const bytes = folder.get(name);
        const recorded = folder.get(`${name}${summed}`);
        if (
            system === undefined ||
            name.endsWith(summed) ||
            bytes === undefined ||
            recorded === undefined
        ) {
            continue;
        }
        const first = decoder.decode(recorded).trim().split(/\s+/u)[0] ?? '';
        if (first === '' || first !== createHash('sha256').update(bytes).digest('hex')) {
            continue;
        }
        shippedOnes.push({ arch: system.arch, bytes, os: system.os, version });
    }
    return shippedOnes;
}

// invariant: a program is embedded compressed, `<os>-<arch>.program.zst`, beside its sum, `<os>-<arch>.sha256`, the
// sum of the program unpacked: each is unpacked to the name the sum is recorded beside, and one that does not unpack
// is left out, as one with no sum is; a file of another kind the build embedded is no guest's.
export async function unpacked(
    files: readonly Embedded[],
): Promise<ReadonlyMap<string, Uint8Array>> {
    const folder = new Map<string, Uint8Array>();
    for (const file of files) {
        if (file.name.endsWith(summed)) {
            folder.set(file.name, await file.bytes());
        } else if (file.name.endsWith(packed)) {
            try {
                folder.set(
                    file.name.slice(0, -packed.length),
                    Bun.zstdDecompressSync(await file.bytes()),
                );
            } catch {
                continue;
            }
        }
    }
    return folder;
}

// value: the files this program embeds, by the names its build gave them; a program run from its sources embeds none.
function carried(): readonly Embedded[] {
    return Bun.embeddedFiles.map((file) => ({
        bytes: async () => await file.bytes(),
        name: String(Reflect.get(file, 'name') ?? ''),
    }));
}

// value: the guest's own programs this build ships, read from the files it embeds.
export async function shipped(files: readonly Embedded[] = carried()): Promise<readonly Guest[]> {
    return guests(await unpacked(files));
}
