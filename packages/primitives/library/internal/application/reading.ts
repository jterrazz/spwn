import { value, withValue } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { Mode } from '@spwn/core/kernel/failure/mode';

import { diskFull, diskRigid, fileLocked, notKept, notUndone } from '../../contract/changing.ts';
import {
    folderForeign,
    folderLinked,
    folderMoved,
    folderRefused,
    noFile,
    noFolder,
    noGit,
    noSource,
    unkept,
    unreadable,
} from '../../contract/modes.ts';
import { errNoGit, errNotExist, ForeignError } from '../../contract/ports.ts';
import type { Filesystem } from '../../contract/ports.ts';
import { fileOf } from '../domain/layout.ts';
import type { Entry } from '../domain/layout.ts';
import { named, shipped, yours } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import type { Place, Source, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { isOpened, recorded } from './recorded.ts';

// value: what is told of a shared source that cannot be read, by its name, and the path of one that is a folder.
export type Unread = (name: string, error: Error, path?: string) => void;

// value: one source as a use case reads it: its name as the tree lists it, its files, and, for a folder of this Mac,
// the place it lies.
export type Read = { readonly name: string; readonly place?: Place; readonly tree: Filesystem };

// value: a file a name says, found in its source.
export type Found = {
    readonly entry: Entry;
    readonly name: Name;
    readonly pinned: Pinned;
    readonly raw: Uint8Array;
};

// value: the source a name of the tree says, empty for the owner's own files.
export function sourced(listed: string): string {
    return listed === yours ? '' : listed;
}

// invariant: a shared source is read only as the record holds it once checked again as it was when it was added: a
// folder where it stands, as it is now, and a repository through its copy, at the commit the record holds alone.
async function followedAt(
    sources: Sources,
    context: Context,
    one: Source,
): Promise<Pick<Read, 'place' | 'tree'>> {
    recorded(one);
    if (isOpened(one)) {
        const place = await sources.folders.place(one.path);
        return { place, tree: place.tree() };
    }
    return { tree: await sources.copies.tree(context, one.name, one.folder, one.commit) };
}

// value: the refusal of a folder or of a part of it, by what is refused, whose repair is the one that sets that right.
export const foreign: Readonly<Record<ForeignError['what'], Mode>> = {
    closed: folderRefused,
    crossed: notUndone,
    disk: diskRigid,
    folder: folderForeign,
    full: diskFull,
    kept: notKept,
    link: folderLinked,
    locked: fileLocked,
    moved: folderMoved,
    part: folderForeign,
};

// value: a failure met reading a shared source: a folder that is a link, another user's, written by others or gone is
// said as such, and so is a Mac with no Git; any other is unreadable.
export function readFailure(one: Pick<Source, 'name'>, error: unknown): Error {
    if (error instanceof ForeignError) {
        return foreign[error.what].because(one.name, error);
    }
    if (error === errNoGit) {
        return noGit.of(one.name);
    }
    return error === errNotExist && 'path' in one
        ? noFolder.of(`${one.name}: ${String(one.path)} is not there`)
        : unreadable.because(one.name, error);
}

// invariant: every source, as the tree lists them: yours, what ships, then each shared source the record holds. One
// shared source that cannot be read, or whose record nothing of Spwn ever writes, is told apart, never reached, and
// refuses none of the others. One that is not `wanted` is not reached at all.
export async function all(
    sources: Sources,
    context: Context,
    unread: Unread,
    wanted: (one: Source) => boolean = () => true,
): Promise<readonly Read[]> {
    let followed: readonly Source[];
    try {
        followed = await sources.followed.list(context);
    } catch (error) {
        throw unkept.because('', error);
    }
    const every: Read[] = [
        { name: yours, place: sources.yours, tree: sources.yours.tree() },
        { name: shipped, tree: sources.shipped },
    ];
    for (const one of followed.filter((held) => wanted(held))) {
        try {
            every.push({ name: one.name, ...(await followedAt(sources, context, one)) });
        } catch (error) {
            unread(one.name, readFailure(one, error), isOpened(one) ? one.path : undefined);
        }
    }
    return every;
}

// invariant: a shared source whose files cannot be told is told apart, and refuses none of the others; yours and what
// ships refuse the read.
export async function apart<Value>(
    one: Read,
    unread: Unread,
    reading: () => Promise<Value>,
): Promise<undefined | Value> {
    try {
        return await reading();
    } catch (error) {
        if (one.name === yours || one.name === shipped || !(error instanceof Error)) {
            throw error;
        }
        unread(one.name, error, one.place?.where('.'));
        return undefined;
    }
}

// value: where a name is read: the files of its source and, for a folder of this Mac, the place it lies; and for a
// repository the commit its record holds, empty otherwise.
export type Pinned = {
    readonly commit: string;
    readonly place?: Place;
    readonly tree: Filesystem;
};

// invariant: a name is read in the one source it says, and in no other. A folder has no commit: what its files hold is
// what is read, now.
export async function pinnedOf(sources: Sources, context: Context, name: Name): Promise<Pinned> {
    if (name.source === '') {
        return { commit: '', place: sources.yours, tree: sources.yours.tree() };
    }
    if (name.source === shipped) {
        return { commit: '', tree: sources.shipped };
    }
    let kept: readonly [Source | undefined, boolean];
    try {
        kept = await sources.followed.get(context, name.source);
    } catch (error) {
        throw unkept.because(name.source, error);
    }
    const [followed, isFollowed] = kept;
    if (followed === undefined || !isFollowed) {
        throw noSource.of(name.source);
    }
    try {
        const at = await followedAt(sources, context, followed);
        return isOpened(followed) ? { commit: '', ...at } : { ...at, commit: followed.commit };
    } catch (error) {
        throw readFailure(followed, error);
    }
}

// value: the bytes of an entry of a source, a failure of the read said of what was asked.
export async function textOf(
    context: Context,
    tree: Filesystem,
    entry: Entry,
    asked: string,
): Promise<Uint8Array> {
    try {
        return await tree.read(context, fileOf(entry));
    } catch (error) {
        throw readFailure({ name: asked }, error);
    }
}

export async function entriesOf(
    context: Context,
    tree: Filesystem,
    sources: Sources,
): ReturnType<typeof read> {
    if (tree !== sources.shipped) {
        return await read(context, tree);
    }
    const entries = sources.index.entries ?? read(context, tree);
    sources.index.entries = entries;
    try {
        return await entries;
    } catch (error) {
        delete sources.index.entries;
        throw error;
    }
}

// value: a text a file would hold once changed, or once made with the entry it then is, which every read of that one
// name in the context answers in its place.
class Proposal {
    readonly entry: Entry | undefined;
    readonly name: Name;
    readonly raw: Uint8Array;

    constructor(name: Name, raw: Uint8Array, entry?: Entry) {
        this.entry = entry;
        this.name = name;
        this.raw = raw;
    }
}
const proposal = Symbol('library.proposal');

export function proposing(context: Context, name: Name, raw: Uint8Array, entry?: Entry): Context {
    return withValue(context, proposal, new Proposal(name, raw, entry));
}

// value: a file the name says, found in its source by its base, whatever its kind, beside the tree it was read in.
// invariant: its source is opened once: what else is read of the entry is read in that same tree.
export async function found(sources: Sources, context: Context, written: string): Promise<Found> {
    const name = named(written);
    const pinned = await pinnedOf(sources, context, name);
    const { tree } = pinned;
    const [entries, faults] = await entriesOf(context, tree, sources);
    const asked = value(context, proposal);
    const proposed = asked instanceof Proposal && asked.name.equals(name) ? asked : undefined;
    const entry = entries.find((one) => one.base === name.base) ?? proposed?.entry;
    if (entry === undefined) {
        // invariant: a name is missing only from folders that were read: one refused may hold it, and is what is said.
        const closed = faults.find((fault) => fault.refused !== undefined)?.refused;
        throw closed === undefined ? noFile.of(written) : readFailure({ name: written }, closed);
    }
    const raw = proposed?.raw ?? (await textOf(context, tree, entry, written));
    return { entry, name, pinned, raw };
}
