import { byBytes } from '@spwn/core/kernel/call/json';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Filesystem, Listed } from '../../contract/ports.ts';
import { kindOf, kinds, retired } from '../domain/kind.ts';
import type { Kind } from '../domain/kind.ts';
import { judged } from '../domain/layout.ts';
import type { Entry, Fault } from '../domain/layout.ts';
import { isBase } from '../domain/name.ts';

function words(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

async function listed(
    context: Context,
    tree: Filesystem,
    folder: string,
): Promise<readonly Listed[]> {
    const names = await tree.list(context, folder);
    return names.toSorted((one, other) => byBytes(one.name, other.name));
}

function folderFault(folder: string): string {
    const said = retired.get(folder);
    if (said !== undefined) {
        return `is no kind now: ${said}`;
    }
    return `is no kind of the Library; its folders are ${kinds.map((kind) => kind.folder).join(', ')}`;
}

// value: what a read of a source gathers: the entries that lie where the layout puts them, and every fault.
type Gathered = { readonly entries: Entry[]; readonly faults: Fault[] };

async function stands(context: Context, tree: Filesystem, path: string): Promise<boolean> {
    try {
        await tree.stat(context, path);
        return true;
    } catch {
        return false;
    }
}

async function readEntry(
    context: Context,
    tree: Filesystem,
    entry: Entry,
    into: Gathered,
): Promise<void> {
    const at = `${entry.kind.folder}/${entry.base}.yaml`;
    let raw: Uint8Array;
    try {
        raw = await tree.read(context, at);
    } catch (error) {
        into.faults.push({ file: at, says: `it cannot be read: ${words(error)}` });
        return;
    }
    for (const says of judged(entry.kind, raw)) {
        into.faults.push({ file: at, says });
    }
    into.entries.push(entry);
}

async function readKind(
    context: Context,
    tree: Filesystem,
    kind: Kind,
    into: Gathered,
): Promise<void> {
    let files: readonly Listed[];
    try {
        files = await listed(context, tree, kind.folder);
    } catch (error) {
        into.faults.push({
            file: `${kind.folder}/`,
            says: `the folder cannot be read: ${words(error)}`,
        });
        return;
    }
    for (const file of files) {
        const at = `${kind.folder}/${file.name}`;
        const name = file.name.endsWith('.yaml') ? file.name.slice(0, -'.yaml'.length) : undefined;
        if (file.folder) {
            if (!(await stands(context, tree, `${at}.yaml`))) {
                into.faults.push({
                    file: `${at}/`,
                    says: `an entry is one file, \`${kind.folder}/<name>.yaml\`; a folder only carries the files of the entry named like it`,
                });
            }
        } else if (file.name === 'README.md' || file.name.startsWith('.')) {
            continue;
        } else if (name === undefined) {
            into.faults.push({
                file: at,
                says: 'a kind holds its files, `<name>.yaml`, and its README alone',
            });
        } else if (isBase(name)) {
            await readEntry(context, tree, { base: name, kind }, into);
        } else {
            into.faults.push({
                file: at,
                says: 'its name is not lowercase letters, digits, dots and dashes',
            });
        }
    }
}

function loose(name: string): boolean {
    return name === 'README.md' || name.startsWith('LICENSE');
}

// invariant: the one layout of every source: a folder per kind at its root, one file per thing in it, a folder beside a
// file only to carry its files, and the README of each folder. A source is read whole: every fault of it is said, by
// file, and only the entries that lie where the layout puts them are answered.
export async function read(
    context: Context,
    tree: Filesystem,
): Promise<readonly [readonly Entry[], readonly Fault[]]> {
    let roots: readonly Listed[];
    try {
        roots = await listed(context, tree, '.');
    } catch (error) {
        return [[], [{ file: '.', says: `the folder cannot be read: ${words(error)}` }]];
    }
    const found: Gathered = { entries: [], faults: [] };
    for (const root of roots) {
        if (root.name.startsWith('.') || (!root.folder && loose(root.name))) {
            continue;
        }
        if (!root.folder) {
            found.faults.push({
                file: root.name,
                says: 'a file of the Library lies in the folder of its kind, `<kind>/<name>.yaml`',
            });
            continue;
        }
        let kind: Kind;
        try {
            kind = kindOf(root.name);
        } catch {
            found.faults.push({ file: `${root.name}/`, says: folderFault(root.name) });
            continue;
        }
        await readKind(context, tree, kind, found);
    }
    const faults = found.faults.toSorted(
        (one, other) => byBytes(one.file, other.file) || byBytes(one.says, other.says),
    );
    return [found.entries, faults];
}
