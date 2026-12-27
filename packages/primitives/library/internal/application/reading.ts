import type { Context } from '@spwn/core/kernel/confirmation/context';

import {
    cloneForeign,
    cloneMoved,
    noFile,
    noGit,
    noSource,
    unkept,
    unreadable,
} from '../../contract/modes.ts';
import { errForeign, errNoGit } from '../../contract/ports.ts';
import type { Filesystem } from '../../contract/ports.ts';
import { fileOf } from '../domain/layout.ts';
import type { Entry } from '../domain/layout.ts';
import { named, shipped, yours } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import { errMoved } from './gateway/gateways.ts';
import type { Source, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { recorded } from './sources.ts';

// value: what is told of a shared source that cannot be read, by its name.
export type Unread = (name: string, error: Error) => void;

// value: one source as a use case reads it: its name as the tree lists it, and its files.
export type Read = { readonly name: string; readonly tree: Filesystem };

// value: a file a name says, found in its source.
export type Found = {
    readonly entry: Entry;
    readonly name: Name;
    readonly pinned: Awaited<ReturnType<typeof pinnedOf>>;
    readonly raw: Uint8Array;
};

// value: the source a name of the tree says, empty for the owner's own files.
export function sourced(listed: string): string {
    return listed === yours ? '' : listed;
}

// invariant: a shared source is read only as the record holds it once checked again as `sources add` checked it, and
// only at the commit the record holds: through its copy, or through the objects of the clone the owner keeps while its
// HEAD is that commit.
async function copyOf(sources: Sources, context: Context, one: Source): Promise<Filesystem> {
    recorded(one);
    if (one.clone !== undefined && one.clone !== '') {
        return await sources.clones.tree(context, one.clone, one.folder, one.commit);
    }
    return await sources.copies.tree(context, one.name, one.folder, one.commit);
}

// value: a failure met reading a shared source: a clone whose HEAD has moved, and one that is a link, another user's or
// written by others, are said as such, as `sources add` says them, and so is a Mac with no Git; any other is unreadable.
function readFailure(name: string, error: unknown): Error {
    if (error === errForeign) {
        return cloneForeign.of(name);
    }
    if (error === errNoGit) {
        return noGit.of(name);
    }
    return error === errMoved ? cloneMoved.of(name) : unreadable.because(name, error);
}

// invariant: every source, as the tree lists them: yours, what ships, then each shared source the record holds. One
// shared source that cannot be read is told apart and refuses none of the others; a record that was tampered with
// refuses the whole read.
export async function all(
    sources: Sources,
    context: Context,
    unread: Unread,
): Promise<readonly Read[]> {
    let followed: readonly Source[];
    try {
        followed = await sources.followed.list(context);
    } catch (error) {
        throw unkept.because('', error);
    }
    const every: Read[] = [
        { name: yours, tree: sources.yours.tree() },
        { name: shipped, tree: sources.shipped },
    ];
    for (const one of followed) {
        try {
            recorded(one);
        } catch (error) {
            throw readFailure(one.name, error);
        }
        try {
            every.push({ name: one.name, tree: await copyOf(sources, context, one) });
        } catch (error) {
            unread(one.name, readFailure(one.name, error));
        }
    }
    return every;
}

// invariant: a name is read in the one source it says, and in no other.
export async function treeOf(sources: Sources, context: Context, name: Name): Promise<Filesystem> {
    const [tree] = await pinnedOf(sources, context, name);
    return tree;
}

// value: the tree a name is read in, and for a shared source the commit its record holds and where it comes from, its
// address then its folder; none of the two otherwise.
export async function pinnedOf(
    sources: Sources,
    context: Context,
    name: Name,
): Promise<readonly [tree: Filesystem, commit: string, origin: string]> {
    if (name.source === '') {
        return [sources.yours.tree(), '', ''];
    }
    if (name.source === shipped) {
        return [sources.shipped, '', ''];
    }
    let kept: readonly [Source, boolean];
    try {
        kept = await sources.followed.get(context, name.source);
    } catch (error) {
        throw unkept.because(name.source, error);
    }
    const [followed, isFollowed] = kept;
    if (!isFollowed) {
        throw noSource.of(name.source);
    }
    try {
        const origin = [followed.address, followed.folder].filter((one) => one !== '').join(' ');
        return [await copyOf(sources, context, followed), followed.commit, origin];
    } catch (error) {
        throw readFailure(name.source, error);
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
        throw unreadable.because(asked, error);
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

// value: a file the name says, found in its source by its base, whatever its kind, beside the tree it was read in.
// invariant: its source is opened once: what else is read of the entry is read in that same tree.
export async function found(sources: Sources, context: Context, written: string): Promise<Found> {
    const name = named(written);
    const pinned = await pinnedOf(sources, context, name);
    const [tree] = pinned;
    const [entries] = await entriesOf(context, tree, sources);
    const entry = entries.find((one) => one.base === name.base);
    if (entry === undefined) {
        throw noFile.of(written);
    }
    return { entry, name, pinned, raw: await textOf(context, tree, entry, written) };
}
