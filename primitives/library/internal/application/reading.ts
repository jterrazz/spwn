import type { Context } from '@spwn/core/kernel/confirmation/context';

import { noFile, noSource, unkept, unreadable } from '../../contract/modes.ts';
import type { Filesystem } from '../../contract/ports.ts';
import { fileOf } from '../domain/layout.ts';
import type { Entry } from '../domain/layout.ts';
import { named, shipped, yours } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import type { Source, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { recorded } from './sources.ts';

// value: one source as a use case reads it: its name as the tree lists it, and its files.
export type Read = { readonly name: string; readonly tree: Filesystem };

// value: a file a name says, found in its source.
export type Found = { readonly entry: Entry; readonly name: Name; readonly raw: Uint8Array };

// value: the source a name of the tree says, empty for the owner's own files.
export function sourced(listed: string): string {
    return listed === yours ? '' : listed;
}

// invariant: a shared source is read only as the record holds it once checked again as `sources add` checked it, and
// only through its copy at the commit the record holds.
async function copyOf(sources: Sources, context: Context, one: Source): Promise<Filesystem> {
    recorded(one);
    return await sources.copies.tree(context, one.name, one.folder, one.commit);
}

// value: every source, as the tree lists them: yours, what ships, then each shared source the record holds.
export async function all(sources: Sources, context: Context): Promise<readonly Read[]> {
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
            every.push({ name: one.name, tree: await copyOf(sources, context, one) });
        } catch (error) {
            throw unreadable.because(one.name, error);
        }
    }
    return every;
}

// invariant: a name is read in the one source it says, and in no other.
export async function treeOf(sources: Sources, context: Context, name: Name): Promise<Filesystem> {
    if (name.source === '') {
        return sources.yours.tree();
    }
    if (name.source === shipped) {
        return sources.shipped;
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
        return await copyOf(sources, context, followed);
    } catch (error) {
        throw unreadable.because(name.source, error);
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

// value: a file the name says, found in its source by its base, whatever its kind.
export async function found(sources: Sources, context: Context, written: string): Promise<Found> {
    const name = named(written);
    const tree = await treeOf(sources, context, name);
    const [entries] = await read(context, tree);
    const entry = entries.find((one) => one.base === name.base);
    if (entry === undefined) {
        throw noFile.of(written);
    }
    return { entry, name, raw: await textOf(context, tree, entry, written) };
}
