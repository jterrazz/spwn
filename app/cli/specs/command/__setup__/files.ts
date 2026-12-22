import { createSystem, realKernel } from '@spwn/core/engine/system';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Files } from '../../../infrastructure/outbound/uses/uses.ts';

// value: the folders a proof made, taken away by `cleared`.
const made: string[] = [];

// value: a folder of its own for a proof, under a short root, so a socket's path below it holds under 104 bytes.
export function folder(): string {
    const path = mkdtempSync(join(tmpdir(), 'spwn-cli-'));
    made.push(path);
    return path;
}

export function cleared(): void {
    for (const path of made.splice(0)) {
        rmSync(path, { force: true, recursive: true });
    }
}

// value: the real files below a folder, through the door, which the system opens once for a home of its own beside
// the proof's, so loading the door leaves nothing in the folder proved.
let system: Promise<{ readonly files: (root: string) => Promise<Files> }> | undefined;

// value: how the kernel would end the process, which no proof lets it.
function unended(code: number): never {
    throw new Error(`the kernel asked to end the proof with ${String(code)}`);
}

export async function opened(root: string): Promise<Files> {
    system ??= (async () => {
        const home = folder();
        const told = await createSystem(realKernel(unended)).opened(
            join(home, '.local', 'state', 'spwn-next'),
            home,
        );
        if ('refused' in told) {
            throw new Error(told.refused);
        }
        return told.local;
    })();
    const local = await system;
    return await local.files(root);
}

// value: every name below a folder, the folder itself first as `.`, sorted as a walk of the folder lists them.
export function walked(root: string, below = ''): readonly string[] {
    const here = below === '' ? '.' : below;
    const names = readdirSync(join(root, below)).toSorted();
    return [
        here,
        ...names.flatMap((name) => {
            const path = below === '' ? name : join(below, name);
            return statSync(join(root, path)).isDirectory() ? walked(root, path) : [path];
        }),
    ];
}

// value: the nine bits of permission of a file or a folder.
export function permissions(path: string): number {
    return statSync(path).mode % 0o1000;
}
