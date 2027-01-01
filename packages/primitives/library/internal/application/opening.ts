import type { Context } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';

import type { OpenedFolder } from '../../contract/documents.ts';
import type { OpenInput } from '../../contract/inputs.ts';
import { badName, taken, unkept, unreadable, unwritable } from '../../contract/modes.ts';
import { errNotExist, ForeignError } from '../../contract/ports.ts';
import type { Filesystem, Opened } from '../../contract/ports.ts';
import { placed } from '../domain/filesystem.ts';
import { said } from '../domain/layout.ts';
import type { ListedEntry } from '../domain/layout.ts';
import { longest, shipped, sourceNamed, named as writtenName } from '../domain/name.ts';
import { errTaken } from './gateway/gateways.ts';
import type { Source, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { foreign } from './reading.ts';
import { isOpened, isSource } from './recorded.ts';
import { everyOf } from './sources.ts';

// value: the source most of the names in these files call by, among those whose file these files are: what the folder
// that holds them is called by its own files. None when they name none of their own.
function calledBy(entries: readonly ListedEntry[]): string | undefined {
    const bases = new Set(entries.map((entry) => entry.base));
    const counted = new Map<string, number>();
    for (const reference of entries.flatMap(({ names }) => names)) {
        const source = ownSource(reference, bases);
        if (source !== undefined) {
            counted.set(source, (counted.get(source) ?? 0) + 1);
        }
    }
    const [most] = [...counted].toSorted(([, one], [, other]) => other - one);
    return most?.[0];
}

function ownSource(reference: string, bases: ReadonlySet<string>): string | undefined {
    try {
        const { base, source } = writtenName(reference);
        return source !== '' && source !== shipped && bases.has(base) ? source : undefined;
    } catch {
        return undefined;
    }
}

// value: the letters whose mark is part of them, each in the letters a name holds.
const LETTERS: Readonly<Record<string, string>> = { ß: 'ss', æ: 'ae', ø: 'o', œ: 'oe' };

// value: a folder's own name as a source could have it: in lowercase, an accented letter without its accent, each run of
// what no name holds a dash. Empty when nothing of it can be kept.
const wordOf = (path: string): string =>
    path
        .slice(path.lastIndexOf('/') + 1)
        .normalize('NFD')
        .replaceAll(/\p{M}+/gu, '')
        .toLowerCase()
        .replaceAll(/[ßæøœ]/gu, (letter) => LETTERS[letter] ?? '')
        .replaceAll(/[^a-z0-9]+/gu, '-')
        .replaceAll(/^[-0-9]+/gu, '')
        .slice(0, longest)
        .replace(/-+$/u, '');

// value: the name a folder is given for want of any other: its own.
function ownName(path: string): string {
    const name = wordOf(path);
    if (!isSource(name)) {
        throw badName.of(`${path}: no name can be made of it, so give one with \`--name <name>\``);
    }
    return name;
}

// value: the names a folder may take by itself, the nearest first: the one its files use or its own, `folder` when it
// has none, then the same with the next number.
function* namesFor(path: string, called: string | undefined): Generator<string> {
    const word = called ?? (wordOf(path) || 'folder');
    if (isSource(word)) {
        yield word;
    }
    for (let next = 2; ; next += 1) {
        const end = `-${String(next)}`;
        yield `${word.slice(0, longest - end.length)}${end}`;
    }
}

// value: a failure met opening a folder: a refusal names the path it is about, any other is said by the path he gave.
function unopened(path: string, error: unknown): Error {
    if (error instanceof FailureError) {
        return error;
    }
    if (error instanceof ForeignError) {
        return foreign[error.what].of(error.message);
    }
    return error === errNotExist
        ? unreadable.of(`${path}: no folder is there`)
        : unreadable.because(path, error);
}

// invariant: a folder is opened once: the same folder under another name, and the folder of yours, are refused. One that
// takes the next free name is refused whatever name it is open under, so a person hears it is open already.
function unopenedYet(every: readonly Source[], { name, path }: Opened, own: string, free: boolean) {
    if (own === path) {
        throw taken.of(`${path} is where your own files are, by their bare names`);
    }
    const twin = every.find((one) => isOpened(one) && one.path === path);
    if (twin !== undefined && (free || twin.name !== name)) {
        throw taken.of(`${path} is open as ${twin.name}`);
    }
}

// invariant: a name has one folder, and one another source has is refused. A folder that is gone from the path it was
// opened at, or whose path leads elsewhere now, gives its name up: `gone` is that path.
async function roomFor(
    sources: Sources,
    every: readonly Source[],
    { name, path }: Opened,
): Promise<string | undefined> {
    const before = every.find((one) => one.name === name);
    if (before === undefined || (isOpened(before) && before.path === path)) {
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

const isTaken = (error: unknown): boolean =>
    error instanceof FailureError && error.mode.code === taken.code;

// invariant: a folder is kept under the name it is handed, or refused; one that takes the next free name passes every one
// that is taken, by another open at the same time too, and is never refused for its name.
async function keptAs(
    sources: Sources,
    context: Context,
    { free, names, path }: { free: boolean; names: Iterable<string>; path: string },
): Promise<string> {
    const own = await sources.folders.real(sources.yours.where('.')).catch(() => '');
    for (const name of names) {
        const source = { name, path };
        const every = await everyOf(sources, context);
        unopenedYet(every, source, own, free);
        try {
            await sources.followed.follow(context, source, await roomFor(sources, every, source));
            return name;
        } catch (error) {
            const told = error === errTaken ? taken.of(name) : error;
            if (!isTaken(told)) {
                throw told instanceof FailureError ? told : unkept.because(name, told);
            }
            if (!free) {
                throw told;
            }
        }
    }
    throw taken.of(path);
}

// invariant: a folder is opened by its real path, one the record can keep, once it is seen to be its owner's alone, and
// nothing is written in it. What is wrong in it is said and refuses nothing: its other files are read.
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
        if (!placed(path) && path !== '/') {
            throw unwritable.of(JSON.stringify(path));
        }
        const place = await sources.folders.place(path);
        tree = place.tree();
        await tree.list(context, '.');
    } catch (error) {
        throw unopened(input.path, error);
    }
    const [entries, faults] = await read(context, tree);
    const called = calledBy(entries);
    const free = input.name === '' && input.free === 'true';
    const names = free
        ? namesFor(path, called)
        : [input.name === '' ? (called ?? ownName(path)) : input.name];
    const name = await keptAs(sources, context, { free, names, path });
    return {
        name,
        path,
        files: entries.length,
        faults: faults.map((fault) => said(fault)),
        ...(called === undefined || called === name ? {} : { expects: called }),
    };
}
