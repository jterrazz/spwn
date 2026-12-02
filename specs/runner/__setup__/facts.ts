import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sumOf, valueOf } from './tree.ts';
import type { Tree } from './tree.ts';

// value: the runner's own folder and the file a person bumps to drop every kept pass at once.
const runner = 'specs/runner';
const epoch = 'specs/runner/epoch';

// value: the sha256 of each toolchain package copied into the clone, by name.
function tarballs(root: string): string[] {
    const folder = join(root, '.artifacts/packages');
    if (!existsSync(folder)) {
        return ['tarballs none'];
    }
    return readdirSync(folder)
        .filter((name) => name.endsWith('.tgz'))
        .toSorted()
        .map(
            (name) =>
                `tarball ${name} ${createHash('sha256')
                    .update(readFileSync(join(folder, name)))
                    .digest('hex')}`,
        );
}

// invariant: the toolchain's part of every key, declared and never measured: the Bun `.bun-version` pins, each
// toolchain package's sha256, the lockfile, the runner's own tree and the epoch. A change of any one changes the fixed
// key, under which no pass of the old one is looked for.
export function toolchain(root: string, tree: Tree): string[] {
    const tracked = (path: string): string => valueOf(tree, { kind: 'tree', path });
    return [
        `bun-version ${tracked('.bun-version')}`,
        ...tarballs(root),
        `lockfile ${tracked('pnpm-lock.yaml')}`,
        `runner ${tracked(runner)}`,
        `epoch ${tracked(epoch)}`,
    ];
}

export function fixedKey(
    toolchainLines: readonly string[],
    suite: string,
    command: readonly string[],
): string {
    return sumOf([...toolchainLines, `suite ${suite}`, `command ${JSON.stringify(command)}`]).slice(
        0,
        32,
    );
}
