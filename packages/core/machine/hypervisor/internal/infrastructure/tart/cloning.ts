import { UnstartedError } from '../../../../../engine/system/contract/errors.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Ran } from '../../../../../engine/system/contract/local.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { identityOf, provedBy, review, verified } from '../../../contract/hypervisor.ts';
import type { Expected, Receipt } from '../../../contract/hypervisor.ts';
import { LeftError } from '../../../contract/left.ts';
import { taken } from '../../../contract/modes.ts';
import { pinned } from '../../../contract/pinned.ts';
import type { Technology } from '../../application/gateway/technology.ts';
import { issued } from './identity.ts';
import type { Cloned } from './pulled.ts';
import { folder } from './pulls.ts';
import type { Runs } from './run.ts';
import { joined, quoted, refusal, thrown, withoutCancel } from './said.ts';
import { cloneOf } from './system.ts';

type Request = { readonly name: string; readonly from: Cloned; readonly image: boolean };

// value: a clone that failed, and whether it was cut: ended before `tart` said how it went, its guest there or not.
type Failed = { readonly cut: boolean; readonly why: Error };

// value: why a clone failed, none when it made its guest. A collision bypasses cleanup, and so does an image's clone
// that was never started: no guest of it can remain.
async function cloning(
    context: Context,
    runs: Runs,
    request: Request,
): Promise<Failed | undefined> {
    const { name, from, image } = request;
    let dispatched = false;
    async function dispatch(): Promise<void> {
        dispatched = true;
        await Promise.resolve();
    }
    const command = runs.command(['clone', from.source, name]);
    let ran: Ran;
    try {
        ran = await runs.run(
            context,
            from.heard === undefined ? command : { ...command, heard: from.heard },
            image ? dispatch : undefined,
        );
    } catch (error) {
        if (image && (!dispatched || error instanceof UnstartedError)) {
            throw error;
        }
        return { cut: true, why: thrown(error) };
    }
    if (ran.exit !== 0 && ran.errors.includes(`VM ${quoted(name)} already exists`)) {
        throw taken.of(name);
    }
    return ran.exit === 0
        ? undefined
        : { cut: context.signal.aborted, why: refusal(from.subject, 'clone', ran) };
}

// value: the cleanup of a machine's clone outside image fetch and build.
async function leftover(context: Context, technology: Technology, name: string): Promise<unknown> {
    try {
        const after = await technology.guests(context);
        if (after.some((guest) => guest.name === name)) {
            await technology.delete(context, name);
        }
        return undefined;
    } catch (error) {
        return error;
    }
}

// value: the folder what a clone copies is kept in: an image of a registry, or a guest.
function kept(source: string): string {
    return pinned(source) ? folder(source) : `${machines}/vms/${source}`;
}

// value: why an image's clone that was cut ended, once its guest stands; one that has none is thrown as it failed.
// invariant: the name alone proves nothing, since a pull is long enough for a person to take it. A guest whose disk is
// no clone of what was cloned is not this one's, and is left as if none stood. One that cannot be told is said to be left.
// invariant: one list, out of the cancel's reach, before which `tart` takes back by itself the layers no run of it still
// fetches (tart 2.42.0, `Root.swift`). Where it cannot be read, the guest is said to be left.
async function standing(
    context: Context,
    technology: Technology,
    { files, from, name }: Request & { readonly files: Files | undefined },
    why: Error,
): Promise<Error> {
    const undo = withoutCancel(context);
    let after: Awaited<ReturnType<Technology['guests']>>;
    try {
        after = await technology.guests(undo);
    } catch (error) {
        throw new LeftError(name, { cause: joined(why, error), identity: '' });
    }
    if (!after.some((guest) => guest.name === name)) {
        throw why;
    }
    const made = await cloneOf(undo, files, { folder: kept(from.source), name });
    if (made === undefined) {
        throw new LeftError(name, { cause: why, identity: '' });
    }
    if (!made) {
        throw why;
    }
    return why;
}

// invariant: the caller holds the name lock, and the name was free under it. A clone `tart` refused by itself made no
// guest: whatever stands there then is a stranger's. One that was cut may have made its guest: once its
// disk proves it, why it was cut is answered, for that guest to be marked and rolled back.
export async function cloned(
    context: Context,
    technology: Technology,
    runs: Runs,
    request: Request,
): Promise<Error | undefined> {
    const { name, image } = request;
    const before = await technology.guests(context);
    if (before.some((guest) => guest.name === name)) {
        throw taken.of(name);
    }
    const failed = await cloning(context, runs, request);
    if (failed === undefined) {
        return undefined;
    }
    const { cut, why } = failed;
    if (!image) {
        throw joined(why, await leftover(withoutCancel(context), technology, name));
    }
    if (cut) {
        return await standing(context, technology, { ...request, files: runs.files }, why);
    }
    const warning = review(name, why);
    warning.cause = why;
    throw warning;
}

// invariant: the guest an image's clone made is marked out of the cancel's reach, so it is never left without what
// proves it; one that cannot be is said to be left.
export async function owned(
    context: Context,
    files: Files | undefined,
    root: string,
    { cut, name }: { readonly cut: Error | undefined; readonly name: string },
): Promise<Receipt> {
    try {
        return await issued(withoutCancel(context), files, root, name);
    } catch (error) {
        throw new LeftError(name, {
            cause: cut === undefined ? error : joined(cut, error),
            identity: '',
        });
    }
}

// value: why a setup failed, once its guest was rolled back, with what the rollback met.
// invariant: even a failed setup owns its receipt until the last cleanup attempt finishes.
export async function rolledBack(
    technology: Technology,
    context: Context,
    name: string,
    { receipt, why }: { readonly receipt: Receipt | undefined; readonly why: unknown },
): Promise<Error> {
    try {
        const undo = withoutCancel(context);
        if (receipt) {
            await verified(technology, undo, name, { receipt, running: false });
        }
        await technology.delete(undo, name, receipt);
        return thrown(why);
    } catch (error) {
        const both = joined(why, error);
        return receipt ? new LeftError(name, { cause: both, identity: receipt.identity }) : both;
    } finally {
        await receipt?.release();
    }
}

// invariant: this is the last check before the runner receives the command. No dispatched
// stop or delete may be repeated, even if a later step or the command itself failed.
export async function beforeDispatch(
    technology: Technology,
    context: Context,
    name: string,
    command: { readonly expected: Expected; readonly verb: string },
): Promise<void> {
    const { expected, verb } = command;
    if (typeof expected === 'string') {
        if (
            provedBy(expected, await identityOf(technology, context, name)) !== 'same' ||
            context.signal.aborted
        ) {
            throw new Error('The image guest changed.');
        }
        return;
    }
    await verified(technology, context, name, { receipt: expected, running: verb === 'stop' });
    if (verb === 'stop' || verb === 'delete') {
        if (expected.dispatched === verb) {
            throw review(name);
        }
        expected.dispatched = verb;
    }
}
