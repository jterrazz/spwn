import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sumOf, valueOf } from './tree.ts';
import type { Tree } from './tree.ts';

// value: the folder of the oracle, whose tree and the root's data it reads are its sum's inputs.
const oracle = '__legacy__/go';

// value: the runner's own folder and the file a person bumps to drop every kept pass at once.
const runner = 'specs/runner';
const epoch = 'specs/runner/epoch';

const pretty = /^PRETTY_NAME="?(?<name>[^"\n]*)"?$/mu;
const trailing = /\/$/u;

function said(command: readonly string[], cwd: string): string {
    try {
        const run = Bun.spawnSync([...command], { cwd, stderr: 'pipe', stdout: 'pipe' });
        return run.exitCode === 0 ? run.stdout.toString().trim() : `exit ${run.exitCode}`;
    } catch {
        return 'none';
    }
}

function release(): string {
    if (existsSync('/etc/os-release')) {
        return pretty.exec(readFileSync('/etc/os-release', 'utf8'))?.groups?.name ?? 'unknown';
    }
    return said(['sw_vers', '-productVersion'], '/');
}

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

// value: the paths of the root the oracle reads, each a line of its `.gitignore` that starts at its root.
function shared(root: string): string[] {
    const file = join(root, oracle, '.gitignore');
    if (!existsSync(file)) {
        return [];
    }
    return readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => line.startsWith('/'))
        .map((line) => line.slice(1).replace(trailing, ''));
}

// invariant: the toolchain's part of every key: the Bun that runs and the one `.bun-version` pins, Go, Node, the root
// `package.json` that pins pnpm through corepack, cargo, the system and its release, each toolchain package's sha256, the lockfile, the oracle's tree and the root's
// data it reads (a superset of the oracle's sum: no file the sum reads changes without one of these), the runner's
// own tree and the epoch. A change of any one changes the fixed key, under which no pass of the old one is looked for.
export function toolchain(root: string, tree: Tree): string[] {
    const tracked = (path: string): string => valueOf(tree, { kind: 'tree', path });
    return [
        `bun ${said(['bun', '--revision'], root)}`,
        `bun-version ${tracked('.bun-version')}`,
        `go ${said(['go', 'version'], root)}`,
        `node ${said(['node', '--version'], root)}`,
        `pnpm ${tracked('package.json')}`,
        `cargo ${said(['cargo', '--version'], root)}`,
        `system ${said(['uname', '-sm'], root)} ${release()}`,
        ...tarballs(root),
        `lockfile ${tracked('pnpm-lock.yaml')}`,
        `oracle ${tracked(oracle)}`,
        ...shared(root).map((path) => `oracle-reads ${path} ${tracked(path)}`),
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
