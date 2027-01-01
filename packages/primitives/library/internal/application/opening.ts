import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { OpenedFolder } from '../../contract/documents.ts';
import type { OpenInput } from '../../contract/inputs.ts';
import { badName, taken, unkept, unreadable } from '../../contract/modes.ts';
import { errNotExist, ForeignError } from '../../contract/ports.ts';
import type { Filesystem, Opened } from '../../contract/ports.ts';
import { references, said } from '../domain/layout.ts';
import type { ListedEntry } from '../domain/layout.ts';
import { named, shipped, sourceNamed } from '../domain/name.ts';
import { errTaken } from './gateway/gateways.ts';
import type { Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { foreign, textOf } from './reading.ts';
import { isOpened, isSource } from './recorded.ts';
import { everyOf } from './sources.ts';

// value: the source most of the names in these files call by, among those whose file these files are: what the folder
// that holds them is called by its own files. None when they name none of their own.
async function calledBy(
    context: Context,
    tree: Filesystem,
    entries: readonly ListedEntry[],
): Promise<string | undefined> {
    const bases = new Set(entries.map((entry) => entry.base));
    const counted = new Map<string, number>();
    for (const entry of entries.filter((one) => one.unread !== true)) {
        for (const reference of references(await textOf(context, tree, entry, entry.base))) {
            const source = ownSource(reference, bases);
            if (source !== undefined) {
                counted.set(source, (counted.get(source) ?? 0) + 1);
            }
        }
    }
    const [most] = [...counted].toSorted(([, one], [, other]) => other - one);
    return most?.[0];
}

function ownSource(reference: string, bases: ReadonlySet<string>): string | undefined {
    try {
        const { base, source } = named(reference);
        return source !== '' && source !== shipped && bases.has(base) ? source : undefined;
    } catch {
        return undefined;
    }
}

// value: the name a folder is given for want of any other: its own, in lowercase, each run of what no name holds a dash.
function ownName(path: string): string {
    const name = path
        .slice(path.lastIndexOf('/') + 1)
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/gu, '-')
        .replaceAll(/^[-0-9]+|-+$/gu, '');
    if (!isSource(name)) {
        throw badName.of(`${path}: no name can be made of it, so give one with \`--name <name>\``);
    }
    return name;
}

// value: a failure met opening a folder: a refusal names the path it is about, any other is said by the path he gave.
function unopened(path: string, error: unknown): Error {
    if (error instanceof ForeignError) {
        return foreign[error.what].of(error.message);
    }
    return error === errNotExist
        ? unreadable.of(`${path}: no folder is there`)
        : unreadable.because(path, error);
}

// invariant: a folder has one name, and a name one folder: the same folder under another name, the folder of yours
// among them, and a name another source has are refused. A folder that is gone from the path it was opened at, or
// whose path leads elsewhere now, gives its name up: `gone` is that path.
async function roomFor(
    sources: Sources,
    context: Context,
    { name, path }: Opened,
): Promise<string | undefined> {
    const own = await sources.folders.real(sources.yours.where('.')).catch(() => '');
    if (own === path) {
        throw taken.of(`${path} is where your own files are, by their bare names`);
    }
    const every = await everyOf(sources, context);
    const before = every.find((one) => one.name === name);
    if (before !== undefined && isOpened(before) && before.path === path) {
        return undefined;
    }
    const twin = every.find((one) => isOpened(one) && one.path === path);
    if (twin !== undefined) {
        throw taken.of(`${path} is open as ${twin.name}`);
    }
    if (before === undefined) {
        return undefined;
    }
    if (!isOpened(before)) {
        throw taken.of(name);
    }
    try {
        await sources.folders.place(before.path);
    } catch (error) {
        if (error === errNotExist || (error instanceof ForeignError && error.what === 'moved')) {
            return before.path;
        }
    }
    throw taken.of(name);
}

// invariant: a folder is opened by its real path, once it is seen to be its owner's alone, and nothing is written in
// it. What is wrong in it is said and refuses nothing: its other files are read.
export async function opened(
    sources: Sources,
    context: Context,
    input: OpenInput,
): Promise<OpenedFolder> {
    if (input.name !== '') {
        sourceNamed(input.name);
    }
    let path: string;
    let tree: Filesystem;
    try {
        path = await sources.folders.real(input.path);
        const place = await sources.folders.place(path);
        tree = place.tree();
        await tree.list(context, '.');
    } catch (error) {
        throw unopened(input.path, error);
    }
    const [entries, faults] = await read(context, tree);
    const called = await calledBy(context, tree, entries);
    const name = input.name === '' ? (called ?? ownName(path)) : input.name;
    const source = { name, path };
    const gone = await roomFor(sources, context, source);
    try {
        await sources.followed.follow(context, source, gone);
    } catch (error) {
        throw error === errTaken ? taken.of(name) : unkept.because(name, error);
    }
    return {
        ...source,
        files: entries.length,
        faults: faults.map((fault) => said(fault)),
        ...(called === undefined || called === name ? {} : { expects: called }),
    };
}
