import { UnstartedError } from '../../../../../engine/system/contract/errors.ts';
import type { Ran } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { identityOf, provedBy, review, verified } from '../../../contract/hypervisor.ts';
import type { Expected, Receipt } from '../../../contract/hypervisor.ts';
import { taken } from '../../../contract/modes.ts';
import type { Technology } from '../../application/gateway/technology.ts';
import type { Cloned } from './pulled.ts';
import type { Runs } from './run.ts';
import { joined, quoted, refusal, thrown, withoutCancel } from './said.ts';

type Request = { readonly name: string; readonly from: Cloned; readonly image: boolean };

// value: why a clone failed, none when it made its guest. A collision bypasses cleanup, and so does an image's clone
// that was never started: no guest of it can remain.
async function cloning(context: Context, runs: Runs, request: Request): Promise<Error | undefined> {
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
        return thrown(error);
    }
    if (ran.exit !== 0 && ran.errors.includes(`VM ${quoted(name)} already exists`)) {
        throw taken.of(name);
    }
    return ran.exit === 0 ? undefined : refusal(from.subject, 'clone', ran);
}

// value: legacy cleanup for a machine clone outside image fetch and build.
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

// invariant: the caller holds the name lock. Image operations never infer ownership from a list
// after a failure. Only a successful clone can receive a new identity for subsequent cleanup. One cancelled is followed
// by one list, before which `tart` takes back by itself the layers no run of it still fetches (tart 2.42.0, `Root.swift`).
export async function cloned(
    context: Context,
    technology: Technology,
    runs: Runs,
    request: Request,
): Promise<void> {
    const { name, image } = request;
    const before = await technology.guests(context);
    if (before.some((guest) => guest.name === name)) {
        throw taken.of(name);
    }
    const failed = await cloning(context, runs, request);
    if (failed !== undefined) {
        if (image) {
            if (context.signal.aborted) {
                await technology.guests(withoutCancel(context)).catch(() => undefined);
            }
            const warning = review(name, failed);
            warning.cause = failed;
            throw warning;
        }
        throw joined(failed, await leftover(withoutCancel(context), technology, name));
    }
}

// invariant: even a failed setup owns its receipt until the last cleanup attempt finishes.
export async function rolledBack(
    technology: Technology,
    context: Context,
    name: string,
    receipt?: Receipt,
): Promise<unknown> {
    try {
        const undo = withoutCancel(context);
        if (receipt) {
            await verified(technology, undo, name, { receipt, running: false });
        }
        await technology.delete(undo, name, receipt);
        return undefined;
    } catch (error) {
        return receipt ? review(name, error) : error;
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
