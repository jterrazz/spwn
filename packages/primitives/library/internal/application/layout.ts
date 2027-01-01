import { byBytes } from '@spwn/core/kernel/call/json';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errNotExist } from '../../contract/ports.ts';
import type { Filesystem, Listed } from '../../contract/ports.ts';
import { kinds } from '../domain/kind.ts';
import type { Kind } from '../domain/kind.ts';
import {
    besideManifest,
    fileOf,
    foldered,
    judged,
    keptBeside,
    manifestOf,
    said,
} from '../domain/layout.ts';
import type { Entry, Fault, ListedEntry } from '../domain/layout.ts';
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

// value: what a read of a source gathers: the entries that lie where the layout puts them, and every fault.
type Gathered = { readonly entries: ListedEntry[]; readonly faults: Fault[] };

// value: whether anything is at a path: one that cannot be told is there, and its read says why.
async function stands(context: Context, tree: Filesystem, path: string): Promise<boolean> {
    try {
        await tree.stat(context, path);
        return true;
    } catch (error) {
        return error !== errNotExist;
    }
}

async function readEntry(
    context: Context,
    tree: Filesystem,
    { beside = [], ...entry }: Entry & { readonly beside?: readonly Fault[] },
    into: Gathered,
): Promise<void> {
    const at = fileOf(entry);
    into.faults.push(...beside);
    const wrong = beside.map((fault) => said(fault));
    let raw: Uint8Array;
    try {
        raw = await tree.read(context, at);
    } catch (error) {
        const says = `it cannot be read: ${words(error)}`;
        into.faults.push({ file: at, says });
        into.entries.push({
            ...entry,
            faults: [...wrong, says],
            names: [],
            summary: '',
            title: '',
            unread: true,
        });
        return;
    }
    const { faults, ...told } = judged(entry.kind, raw);
    for (const says of faults) {
        into.faults.push({ file: at, says });
    }
    into.entries.push({ ...entry, ...told, faults: [...wrong, ...faults] });
}

// value: the words of the refusal of a folder that is no entry, by the kind it lies in.
function strayFolder(kind: Kind): string {
    return kind.word === foldered
        ? `an entry is one file, \`${kind.folder}/<name>.yaml\`, or a folder holding its manifest, \`${kind.folder}/<name>/${manifestOf(kind)}\`; any other folder only carries the files of the entry named like it`
        : `an entry is one file, \`${kind.folder}/<name>.yaml\`; a folder only carries the files of the entry named like it`;
}

// invariant: a folder of a kind is the files of the entry named like it, `<kind>/<name>.yaml` beside it; or, for a
// plugin, the entry itself, holding its manifest `plugin.yaml` and nothing beside it but its folders `files/`,
// `scripts/` and `bin/`. One name is never both, and a folder that is neither is refused.
// invariant: a plugin's folder holds its manifest and, beside it, only the folders `bin/`, `files/` and `scripts/`;
// anything else in it is a fault of its own, a hidden file left aside.
async function strays(
    context: Context,
    tree: Filesystem,
    kind: Kind,
    at: string,
): Promise<readonly Fault[]> {
    let items: readonly Listed[];
    try {
        items = await listed(context, tree, at);
    } catch (error) {
        return [{ file: `${at}/`, says: `the folder cannot be read: ${words(error)}` }];
    }
    const manifest = manifestOf(kind);
    const allowed = besideManifest.map((word) => `\`${word}/\``).join(', ');
    return items
        .filter((one) => !one.name.startsWith('.'))
        .filter((one) => (one.folder ? !besideManifest.includes(one.name) : one.name !== manifest))
        .map((one) => ({
            file: `${at}/${one.name}`,
            says:
                keptBeside(one.name) ??
                `a plugin's folder holds its manifest \`${manifest}\` and, beside it, only the folders ${allowed}`,
        }));
}

async function readFolder(
    context: Context,
    tree: Filesystem,
    folder: { readonly at: string; readonly kind: Kind; readonly name: string },
    into: Gathered,
): Promise<void> {
    const { at, kind, name } = folder;
    const outside = await stands(context, tree, `${at}.yaml`);
    const manifest = `${at}/${manifestOf(kind)}`;
    const inside = kind.word === foldered && (await stands(context, tree, manifest));
    if (outside && inside) {
        into.faults.push({
            file: `${at}/`,
            says: `one plugin is written once: \`${kind.folder}/${name}.yaml\` beside the folder, or \`${manifest}\` inside it, never both`,
        });
        return;
    }
    if (outside) {
        return;
    }
    if (!inside) {
        into.faults.push({ file: `${at}/`, says: strayFolder(kind) });
        return;
    }
    if (!isBase(name)) {
        into.faults.push({
            file: `${at}/`,
            says: 'its name is not lowercase letters, digits, dots and dashes',
        });
        return;
    }
    const beside = await strays(context, tree, kind, at);
    await readEntry(context, tree, { base: name, beside, inside: true, kind }, into);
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
            refused: error instanceof Error ? error : new Error(String(error)),
            says: `the folder cannot be read: ${words(error)}`,
        });
        return;
    }
    for (const file of files) {
        const at = `${kind.folder}/${file.name}`;
        const name = file.name.endsWith('.yaml') ? file.name.slice(0, -'.yaml'.length) : undefined;
        if (file.folder) {
            await readFolder(context, tree, { at, kind, name: file.name }, into);
        } else if (file.name === 'README.md' || file.name.startsWith('.')) {
            continue;
        } else if (name === undefined) {
            into.faults.push({
                file: at,
                says:
                    keptBeside(file.name) ??
                    'a kind holds its files, `<name>.yaml`, and its README alone',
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

// invariant: the one layout of every source: a folder per kind at its root, one file per thing in it, a folder beside a
// file only to carry its files, and the README of each folder. Whatever else its root holds is left aside, read by
// nothing, but a folder with the word of a kind in place of its folder, which is said. A source is read whole: every
// fault of it is said, by file, and refuses none of its other files.
export async function read(
    context: Context,
    tree: Filesystem,
): Promise<readonly [readonly ListedEntry[], readonly Fault[]]> {
    let roots: readonly Listed[];
    try {
        roots = await listed(context, tree, '.');
    } catch (error) {
        return [[], [{ file: '.', says: `the folder cannot be read: ${words(error)}` }]];
    }
    const found: Gathered = { entries: [], faults: [] };
    for (const root of roots) {
        const kind = kinds.find((one) => one.folder === root.name);
        if (kind !== undefined) {
            await readKind(context, tree, kind, found);
            continue;
        }
        const meant = root.folder ? kinds.find((one) => one.word === root.name) : undefined;
        if (meant !== undefined) {
            found.faults.push({
                file: `${root.name}/`,
                says: `it is not read: the folder of its kind is \`${meant.folder}/\``,
            });
        }
    }
    const faults = found.faults.toSorted(
        (one, other) => byBytes(one.file, other.file) || byBytes(one.says, other.says),
    );
    return [found.entries, faults];
}
