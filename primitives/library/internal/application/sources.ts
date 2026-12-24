import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held as failureOf } from '@spwn/core/kernel/failure/failure';
import type { FailureError } from '@spwn/core/kernel/failure/failure';
import { from } from '@spwn/core/kernel/failure/mode';
import { became, several } from '@spwn/core/kernel/failure/several';

import type {
    Followed,
    Sources as Listed,
    Moved,
    Removed,
    Updated,
} from '../../contract/documents.ts';
import type { AddInput } from '../../contract/inputs.ts';
import {
    invalid,
    noGit,
    notFollowed,
    taken,
    unkept,
    unreachable,
    unreadable,
} from '../../contract/modes.ts';
import { errNoGit } from '../../contract/ports.ts';
import type { Filesystem } from '../../contract/ports.ts';
import { addressed, same } from '../domain/address.ts';
import { cloned } from '../domain/clone.ts';
import { fileOf, references, said } from '../domain/layout.ts';
import type { Fault } from '../domain/layout.ts';
import { inside, sourceNamed } from '../domain/name.ts';
import { addedClone, listedClone, movedClone } from './clones.ts';
import { errTaken } from './gateway/gateways.ts';
import type { Source, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';

function shown(one: Source): Followed {
    return { name: one.name, url: one.address, folder: one.folder, commit: one.commit };
}

// value: a source the record holds as a clone the owner keeps, by its path; none for a copy.
export function clonedOf(one: Source): (Source & { clone: string }) | undefined {
    return one.clone === undefined || one.clone === '' ? undefined : { ...one, clone: one.clone };
}

export async function kept(sources: Sources, context: Context): Promise<Listed> {
    let every: readonly Source[];
    try {
        every = await sources.followed.list(context);
    } catch (error) {
        throw unkept.because('', error);
    }
    const listed: Followed[] = [];
    for (const one of every) {
        const clone = clonedOf(one);
        if (clone === undefined) {
            listed.push(shown(one));
            continue;
        }
        try {
            recorded(clone);
        } catch (error) {
            throw unkept.because(one.name, error);
        }
        listed.push(await listedClone(sources, context, clone));
    }
    return { sources: listed };
}

// value: the failure of a source the record holds that `sources add` never writes.
const errRecorded = new Error(
    'the record holds a source that would be refused if it were added now: its name, its address or its folder',
);

// invariant: the record is written by the brick that keeps it, and is read as anyone's: each source it answers is
// checked again as `sources add` checked it, its name, its address and its folder, before git or a copy is reached.
export function recorded(one: Source): void {
    let folder: string;
    try {
        sourceNamed(one.name);
        addressed(one.address);
        folder = inside(one.folder);
        if (one.clone !== undefined && one.clone !== '') {
            cloned(one.clone);
        }
    } catch {
        throw errRecorded;
    }
    if (folder !== one.folder) {
        throw errRecorded;
    }
}

async function held(
    sources: Sources,
    context: Context,
    name: string,
): Promise<readonly [Source, boolean]> {
    try {
        return await sources.followed.get(context, name);
    } catch (error) {
        throw unkept.because(name, error);
    }
}

async function faultsOf(
    name: string,
    reading: Promise<Filesystem>,
    context: Context,
): Promise<readonly Fault[]> {
    try {
        const [, faults] = await read(context, await reading);
        return faults;
    } catch (error) {
        throw error === errNoGit ? noGit.of(name) : unreadable.because(name, error);
    }
}

// value: the failure of a copy that could not be fetched: a Mac with no Git reached nothing, and its address is sound.
function unfetched(name: string, error: unknown): Error {
    return error === errNoGit ? noGit.of(name) : unreachable.because(name, error);
}

// invariant: a source is followed only once its address is checked, its copy is whole, stands at the commit fetched
// and its folder holds the layout of the Library; until then nothing of it is kept in the memory. One of that name at
// another address is never written over, before git is asked or after.
export async function added(
    sources: Sources,
    context: Context,
    input: AddInput,
): Promise<Followed> {
    const name = sourceNamed(input.name);
    const folder = inside(input.folder);
    if (input.clone !== '') {
        cloned(input.clone);
        const before = await held(sources, context, name);
        return await addedClone(sources, context, { ...input, folder, name }, before);
    }
    const address = addressed(input.url);
    const [before, isFollowed] = await held(sources, context, name);
    if (isFollowed && (!same(before.address, address) || clonedOf(before) !== undefined)) {
        throw taken.of(name);
    }
    let commit: string;
    try {
        commit = await sources.copies.fetch(context, name, address);
    } catch (error) {
        throw unfetched(name, error);
    }
    const faults = await faultsOf(
        name,
        sources.copies.tree(context, name, folder, commit),
        context,
    );
    if (faults.length > 0) {
        throw invalid.of(`${name}\n${faults.map((fault) => said(fault)).join('\n')}`);
    }
    const source = { address, commit, folder, name };
    try {
        await sources.followed.follow(context, source);
    } catch (error) {
        throw error === errTaken ? taken.of(name) : unkept.because(name, error);
    }
    return shown(source);
}

export async function removed(sources: Sources, context: Context, name: string): Promise<Removed> {
    const [, isFollowed] = await held(sources, context, name);
    if (!isFollowed) {
        throw notFollowed.of(name);
    }
    const pointed: string[] = [];
    const tree = sources.yours.tree();
    const [entries] = await read(context, tree);
    for (const entry of entries) {
        let raw: Uint8Array;
        try {
            raw = await tree.read(context, fileOf(entry));
        } catch (error) {
            throw unreadable.because(fileOf(entry), error);
        }
        if (references(raw).some((reference) => reference.startsWith(`@${name}/`))) {
            pointed.push(entry.base);
        }
    }
    try {
        await sources.followed.forget(context, name);
    } catch (error) {
        throw unkept.because(name, error);
    }
    return { name, pointed };
}

async function moved(sources: Sources, context: Context, one: Source): Promise<Moved> {
    let commit: string;
    let changed: readonly string[];
    try {
        commit = await sources.copies.fetch(context, one.name, addressed(one.address));
        changed = await sources.copies.changed(context, one.name, one.commit, commit);
    } catch (error) {
        throw unfetched(one.name, error);
    }
    try {
        await sources.followed.follow(context, { ...one, commit });
    } catch (error) {
        throw unkept.because(one.name, error);
    }
    return { name: one.name, from: one.commit, to: commit, changed };
}

// invariant: a failure says which sources were updated, since each one stands at its new commit, and every one that was
// not, with why, and the ones an ended call never tried. A source that failed alone is its own failure.
function partly(
    moves: readonly Moved[],
    missed: ReadonlyMap<string, FailureError>,
    untried: readonly Source[],
): FailureError {
    const [first, ...more] = missed.values();
    if (first !== undefined && more.length === 0 && moves.length + untried.length === 0) {
        return first;
    }
    const subject = became(
        [moves.map((one) => one.name), 'updated'],
        [[...missed.keys()], 'not updated'],
        [untried.map((one) => one.name), 'not tried'],
    );
    return several([...missed.values()], subject);
}

// value: the sources an update moves: the one named, or every one followed, each checked as the record holds it.
export async function chosen(
    sources: Sources,
    context: Context,
    name: string,
): Promise<readonly Source[]> {
    let followed: readonly Source[];
    try {
        followed = await sources.followed.list(context);
    } catch (error) {
        throw unkept.because('', error);
    }
    if (name !== '') {
        followed = followed.filter((one) => one.name === name);
        if (followed.length === 0) {
            throw notFollowed.of(name);
        }
    }
    for (const one of followed) {
        try {
            recorded(one);
        } catch (error) {
            throw unkept.because(one.name, error);
        }
    }
    return followed;
}

// invariant: an update moves a source only once its copy is whole: a source git cannot reach fails at once, and its
// copy and its commit stay as they were. The others are updated all the same, unless the caller ended the call.
export async function updated(sources: Sources, context: Context, name: string): Promise<Updated> {
    const followed = await chosen(sources, context, name);
    const moves: Moved[] = [];
    const missed = new Map<string, FailureError>();
    let untried: readonly Source[] = [];
    for (const [at, one] of followed.entries()) {
        const clone = clonedOf(one);
        const moving =
            clone === undefined
                ? moved(sources, context, one)
                : movedClone(sources, context, clone);
        try {
            moves.push(await moving);
        } catch (error) {
            if (failureOf(error) === undefined && !context.signal.aborted) {
                throw error;
            }
            missed.set(one.name, from(error));
            if (context.signal.aborted) {
                untried = followed.slice(at + 1);
                break;
            }
        }
    }
    if (missed.size > 0) {
        throw partly(moves, missed, untried);
    }
    return { sources: moves };
}
