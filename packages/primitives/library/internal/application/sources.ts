import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held as failureOf } from '@spwn/core/kernel/failure/failure';
import type { FailureError } from '@spwn/core/kernel/failure/failure';
import { from } from '@spwn/core/kernel/failure/mode';
import { became, several } from '@spwn/core/kernel/failure/several';

import type { Followed, Sources as Listed, Moved, Updated } from '../../contract/documents.ts';
import type { AddInput } from '../../contract/inputs.ts';
import {
    invalid,
    noGit,
    notFollowed,
    readLive,
    taken,
    unkept,
    unreachable,
    unreadable,
} from '../../contract/modes.ts';
import { errNoGit } from '../../contract/ports.ts';
import type { Filesystem, Opened, Shared } from '../../contract/ports.ts';
import { addressed, same } from '../domain/address.ts';
import { said } from '../domain/layout.ts';
import type { Fault } from '../domain/layout.ts';
import { inside, sourceNamed } from '../domain/name.ts';
import { errTaken } from './gateway/gateways.ts';
import type { Source, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { readFailure } from './reading.ts';
import { isOpened, recorded } from './recorded.ts';

function shown(one: Shared): Followed {
    return { name: one.name, url: one.address, folder: one.folder, commit: one.commit };
}

// value: a folder as it is listed, with why it cannot be read when it cannot: nothing of its files is read for it.
async function listedFolder(sources: Sources, context: Context, one: Opened): Promise<Followed> {
    const { name, path } = one;
    try {
        const place = await sources.folders.place(path);
        await place.tree().list(context, '.');
        return { name, path };
    } catch (error) {
        return { name, path, fault: readFailure(one, error).message };
    }
}

export async function kept(sources: Sources, context: Context): Promise<Listed> {
    const listed: Followed[] = [];
    for (const one of await everyOf(sources, context)) {
        if (!isOpened(one)) {
            listed.push(shown(one));
            continue;
        }
        try {
            recorded(one);
        } catch (error) {
            const { name, path } = one;
            listed.push({ name, path, fault: unkept.because(name, error).message });
            continue;
        }
        listed.push(await listedFolder(sources, context, one));
    }
    return { sources: listed };
}

export async function everyOf(sources: Sources, context: Context): Promise<readonly Source[]> {
    try {
        return await sources.followed.list(context);
    } catch (error) {
        throw unkept.because('', error);
    }
}

export async function followedBy(
    sources: Sources,
    context: Context,
    name: string,
): Promise<Source | undefined> {
    try {
        const [source, found] = await sources.followed.get(context, name);
        return found ? source : undefined;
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
    const address = addressed(input.url);
    const before = await followedBy(sources, context, name);
    if (before !== undefined && (isOpened(before) || !same(before.address, address))) {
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

async function moved(sources: Sources, context: Context, one: Shared): Promise<Moved> {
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
    untried: readonly Shared[],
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

// value: the repositories an update moves: the one named, or every one followed, each checked as the record holds it. A
// folder is read as it is, so none is ever moved: one named is refused, and the others are passed over.
export async function chosen(
    sources: Sources,
    context: Context,
    name: string,
): Promise<readonly Shared[]> {
    const every = await everyOf(sources, context);
    const asked = name === '' ? every : every.filter((one) => one.name === name);
    if (name !== '' && asked.length === 0) {
        throw notFollowed.of(name);
    }
    const followed = asked.flatMap((one) => (isOpened(one) ? [] : [one]));
    if (name !== '' && followed.length === 0) {
        throw readLive.of(name);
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
    let untried: readonly Shared[] = [];
    for (const [at, one] of followed.entries()) {
        try {
            moves.push(await moved(sources, context, one));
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
