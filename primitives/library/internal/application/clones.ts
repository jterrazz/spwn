import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Followed, Moved } from '../../contract/documents.ts';
import type { AddInput } from '../../contract/inputs.ts';
import {
    badAddress,
    cloneForeign,
    cloneMoved,
    invalid,
    taken,
    unkept,
    unreadable,
} from '../../contract/modes.ts';
import { errForeign } from '../../contract/ports.ts';
import { addressed, same } from '../domain/address.ts';
import { cloned, relaid } from '../domain/clone.ts';
import { said } from '../domain/layout.ts';
import { errMoved, errTaken } from './gateway/gateways.ts';
import type { Source, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';

// value: a failure met reading a clone, as the Library says it: a clone that is a link, another user's or written by
// others, one whose HEAD has moved, and any other, said with the words that lay it again.
export function cloneFailure(
    name: string,
    one: Pick<Source, 'address' | 'clone'>,
    error: unknown,
): Error {
    if (error === errForeign) {
        return cloneForeign.of(name);
    }
    if (error === errMoved) {
        return cloneMoved.of(name);
    }
    return unreadable.because(`${name}: ${relaid(one.address, one.clone ?? '')}`, error);
}

async function faulted(
    sources: Sources,
    context: Context,
    one: Source & { clone: string },
): Promise<void> {
    let faults;
    try {
        [, faults] = await read(
            context,
            await sources.clones.tree(context, one.clone, one.folder, one.commit),
        );
    } catch (error) {
        throw cloneFailure(one.name, one, error);
    }
    if (faults.length > 0) {
        throw invalid.of(`${one.name}\n${faults.map((fault) => said(fault)).join('\n')}`);
    }
}

// invariant: a clone is followed only once its path is clean and absolute, its origin is an address over https or ssh,
// the one asked when one is, and its HEAD's commit holds the layout of the Library: the record then holds that commit,
// and nothing of the clone was fetched, checked out or written. One of that name at another clone or address is never
// written over.
export async function addedClone(
    sources: Sources,
    context: Context,
    input: AddInput & { readonly folder: string; readonly name: string },
    before: readonly [Source, boolean],
): Promise<Followed> {
    const clone = cloned(input.clone);
    const { name, folder } = input;
    let origin: string;
    let commit: string;
    try {
        origin = await sources.clones.origin(context, clone);
        commit = await sources.clones.head(context, clone);
    } catch (error) {
        throw cloneFailure(name, { address: input.url, clone }, error);
    }
    const address = addressed(origin);
    if (input.url !== '' && !same(addressed(input.url), address)) {
        throw badAddress.of(`${name}: the origin of ${clone} is not ${input.url}`);
    }
    const [kept, isFollowed] = before;
    if (isFollowed && (kept.clone !== clone || !same(kept.address, address))) {
        throw taken.of(name);
    }
    const source = { address, clone, commit, folder, name };
    await faulted(sources, context, source);
    try {
        await sources.followed.follow(context, source);
    } catch (error) {
        throw error === errTaken ? taken.of(name) : unkept.because(name, error);
    }
    return {
        name,
        url: address,
        folder,
        commit,
        clone,
        moved: false,
        dirty: await dirtyOf(sources, context, source),
    };
}

async function dirtyOf(
    sources: Sources,
    context: Context,
    one: Source & { clone: string },
): Promise<number> {
    try {
        return await sources.clones.dirty(context, one.clone);
    } catch (error) {
        throw cloneFailure(one.name, one, error);
    }
}

// value: a clone as `sources list` says it: its path, whether its HEAD has moved from the commit its record holds,
// and how many files of its work tree differ from its HEAD.
export async function listedClone(
    sources: Sources,
    context: Context,
    one: Source & { clone: string },
): Promise<Followed> {
    let head: string;
    try {
        head = await sources.clones.head(context, one.clone);
    } catch (error) {
        throw cloneFailure(one.name, one, error);
    }
    const dirty = await dirtyOf(sources, context, one);
    const { address: url, clone, commit, folder, name } = one;
    return { name, url, folder, commit, clone, moved: head !== commit, dirty };
}

// invariant: an update of a clone takes its HEAD and fetches nothing: what changed is read between the two commits
// through git's objects, the new commit holds the layout of the Library, and only then is the record written.
export async function movedClone(
    sources: Sources,
    context: Context,
    one: Source & { clone: string },
): Promise<Moved> {
    let commit: string;
    let changed: readonly string[];
    try {
        commit = await sources.clones.head(context, one.clone);
        changed = await sources.clones.changed(context, one.clone, one.commit, commit);
    } catch (error) {
        throw cloneFailure(one.name, one, error);
    }
    await faulted(sources, context, { ...one, commit });
    try {
        await sources.followed.follow(context, { ...one, commit });
    } catch (error) {
        throw unkept.because(one.name, error);
    }
    const dirty = await dirtyOf(sources, context, one);
    return { name: one.name, from: one.commit, to: commit, changed, dirty };
}
