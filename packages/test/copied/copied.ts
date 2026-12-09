import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: a folder held to the commit of git it was copied from: the name of that commit, the files of the commit the
// folder leaves out, and every way the folder, or the record of the commit, is not that commit.
export type Copied = {
    readonly commit: string;
    readonly differences: readonly string[];
    readonly left: readonly string[];
};

// value: a file of a commit's tree as `git ls-tree -r` writes it: its mode, the name of its blob, and its path.
type Entry = { readonly mode: string; readonly name: string; readonly path: string };

const listed = /^(?<mode>100644|100755|120000) blob (?<name>[0-9a-f]{40})\t(?<path>[^\t]+)$/u;

// value: the name git gives an object of its kind and bytes.
function named(kind: string, bytes: Buffer): string {
    return createHash('sha1')
        .update(Buffer.concat([Buffer.from(`${kind} ${bytes.length}\0`), bytes]))
        .digest('hex');
}

function entriesOf(tree: string): readonly Entry[] {
    return tree
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => {
            const found = listed.exec(line)?.groups;
            if (found?.mode === undefined || found.name === undefined || found.path === undefined) {
                throw new Error(
                    `the record of the tree holds a line git ls-tree -r writes not: ${line}`,
                );
            }
            return { mode: found.mode, name: found.name, path: found.path };
        });
}

// value: a row of a tree as git writes it, and the key git sorts it by: its name, a folder's with a `/` after it.
type Row = { readonly key: Buffer; readonly row: Buffer };

function row(mode: string, name: string, object: string, after: string): Row {
    return {
        key: Buffer.from(`${name}${after}`),
        row: Buffer.concat([Buffer.from(`${mode} ${name}\0`), Buffer.from(object, 'hex')]),
    };
}

// invariant: a tree is named as git names it: its rows sorted by their names' bytes, a folder's name read with a `/`
// after it, so a record whose files are not the commit's tree is told from it.
function treeOf(entries: readonly Entry[]): string {
    const below = new Map<string, Entry[]>();
    const rows: Row[] = [];
    for (const entry of entries) {
        const slash = entry.path.indexOf('/');
        if (slash === -1) {
            rows.push(row(entry.mode, entry.path, entry.name, ''));
            continue;
        }
        const folder = entry.path.slice(0, slash);
        below.set(folder, [
            ...(below.get(folder) ?? []),
            { ...entry, path: entry.path.slice(slash + 1) },
        ]);
    }
    for (const [folder, inner] of below) {
        rows.push(row('40000', folder, treeOf(inner), '/'));
    }
    return named(
        'tree',
        Buffer.concat(
            rows.toSorted((one, other) => Buffer.compare(one.key, other.key)).map((one) => one.row),
        ),
    );
}

// value: every file a folder holds, by its path below the folder, and its bytes; anything that is no file or folder is
// held as none, so it is told from the commit.
export function heldIn(folder: string): ReadonlyMap<string, Buffer | undefined> {
    const held = new Map<string, Buffer | undefined>();
    const walk = (below: string): void => {
        for (const one of readdirSync(join(folder, below), { withFileTypes: true })) {
            const path = below === '' ? one.name : `${below}/${one.name}`;
            if (one.isDirectory()) {
                walk(path);
            } else {
                held.set(path, one.isFile() ? readFileSync(join(folder, path)) : undefined);
            }
        }
    };
    walk('');
    return held;
}

// invariant: a folder is a copy of a commit when the commit's object names its tree, the record of that tree's files
// makes that tree, and every file the folder holds is the blob the record names at its path: the record proves itself,
// so neither a file nor the record can be changed alone.
export function copiedFrom(
    held: ReadonlyMap<string, Buffer | undefined>,
    object: Buffer,
    tree: string,
): Copied {
    const commit = named('commit', object);
    const entries = entriesOf(tree);
    const differences: string[] = [];
    const said = /^tree (?<tree>[0-9a-f]{40})\n/u.exec(object.toString('utf8'))?.groups?.tree;
    const made = treeOf(entries);
    if (said !== made) {
        differences.push(
            `commit ${commit} names the tree ${said ?? 'none'}, its record makes ${made}`,
        );
    }
    const byPath = new Map(entries.map((entry) => [entry.path, entry]));
    for (const [path, bytes] of [...held].toSorted(([one], [other]) => one.localeCompare(other))) {
        const entry = byPath.get(path);
        if (entry === undefined || bytes === undefined) {
            differences.push(`${path} is no file of ${commit}`);
        } else if (named('blob', bytes) !== entry.name) {
            differences.push(`${path} differs from its file at ${commit}`);
        }
    }
    return {
        commit,
        differences,
        left: entries.map((entry) => entry.path).filter((path) => !held.has(path)),
    };
}
