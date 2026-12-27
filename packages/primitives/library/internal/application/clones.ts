import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';

import { notCounted } from '../../contract/documents.ts';
import type { Followed, Moved } from '../../contract/documents.ts';
import type { AddInput } from '../../contract/inputs.ts';
import {
    badAddress,
    cloneForeign,
    cloneMoved,
    invalid,
    noGit,
    signedAddress,
    taken,
    unkept,
    unreadable,
} from '../../contract/modes.ts';
import { errForeign, errNoGit } from '../../contract/ports.ts';
import { addressed, same } from '../domain/address.ts';
import { cloned, relaid } from '../domain/clone.ts';
import { said } from '../domain/layout.ts';
import { errMoved, errTaken } from './gateway/gateways.ts';
import type { Source, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';

// value: a failure met reading a clone, as the Library says it: a clone that is a link, another user's or written by
// others, one whose HEAD has moved, a Mac with no Git to read it, whose clone is never told to be laid again, and any
// other, said with the words that lay it again.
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
    if (error === errNoGit) {
        return noGit.of(name);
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
    const address = originOf(name, clone, origin);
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
    return { name, url: address, folder, commit, clone, moved: false, dirty: notCounted };
}

// invariant: a clone's origin is followed only as an address over https or ssh that carries no sign-in, and a refused
// origin is never said: it may be a path of this Mac or hold a token, so the refusal names the clone alone.
function originOf(name: string, clone: string, origin: string): string {
    try {
        return addressed(origin);
    } catch (error) {
        if (held(error)?.mode === signedAddress) {
            throw signedAddress.of(
                `${name}: the origin of ${clone} carries a sign-in, which is never kept`,
            );
        }
        throw badAddress.of(`${name}: the origin of ${clone} is no address over https or ssh`);
    }
}

// invariant: a clone as `sources list` says it: its path, whether its HEAD has moved from the commit its record holds,
// and that the files of its work tree that differ are not counted; a clone that cannot be read is said by the code of
// its failure, and never fails the list of the others.
export async function listedClone(
    sources: Sources,
    context: Context,
    one: Source & { clone: string },
): Promise<Followed> {
    const { address: url, clone, commit, folder, name } = one;
    let head: string;
    try {
        head = await sources.clones.head(context, one.clone);
    } catch (error) {
        const fault = held(cloneFailure(one.name, one, error))?.mode.code ?? unreadable.code;
        return { name, url, folder, commit, clone, fault };
    }
    return { name, url, folder, commit, clone, moved: head !== commit, dirty: notCounted };
}

// invariant: a clone is followed at the address its record holds: one whose origin now names another repository is
// another source, refused before its new commit is read, and the record stays as it was.
async function sameOrigin(
    sources: Sources,
    context: Context,
    one: Source & { clone: string },
): Promise<void> {
    let origin: string;
    try {
        origin = await sources.clones.origin(context, one.clone);
    } catch (error) {
        throw cloneFailure(one.name, one, error);
    }
    const address = originOf(one.name, one.clone, origin);
    if (!same(address, one.address)) {
        throw taken.of(
            `${one.name}: ${one.clone} now comes from ${address}, and it was followed from ${one.address}`,
        );
    }
}

// value: the commit an update of a clone would take and the files that differ there, read through git's objects alone,
// once its origin is the one followed and that commit holds the layout of the Library.
export async function aheadOf(
    sources: Sources,
    context: Context,
    one: Source & { clone: string },
): Promise<{ readonly changed: readonly string[]; readonly commit: string }> {
    await sameOrigin(sources, context, one);
    let commit: string;
    let changed: readonly string[];
    try {
        commit = await sources.clones.head(context, one.clone);
        changed = await sources.clones.changed(context, one.clone, one.commit, commit);
    } catch (error) {
        throw cloneFailure(one.name, one, error);
    }
    await faulted(sources, context, { ...one, commit });
    return { changed, commit };
}

// invariant: an update of a clone takes its HEAD and fetches nothing: what changed is read between the two commits
// through git's objects, the new commit holds the layout of the Library, and only then is the record written.
export async function movedClone(
    sources: Sources,
    context: Context,
    one: Source & { clone: string },
): Promise<Moved> {
    const { changed, commit } = await aheadOf(sources, context, one);
    try {
        await sources.followed.follow(context, { ...one, commit });
    } catch (error) {
        throw unkept.because(one.name, error);
    }
    return { name: one.name, from: one.commit, to: commit, changed, dirty: notCounted };
}
