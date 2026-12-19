import type { Ran } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Receipt } from '../../../contract/hypervisor.ts';
import { taken } from '../../../contract/modes.ts';
import type { Technology } from '../../application/gateway/technology.ts';
import type { Cloned } from './pulled.ts';
import type { Runs } from './run.ts';
import { joined, quoted, refusal, thrown, withoutCancel } from './said.ts';

// value: why a clone failed, none when it made its guest. A collision bypasses cleanup.
async function cloning(
    context: Context,
    runs: Runs,
    name: string,
    from: Cloned,
): Promise<Error | undefined> {
    const command = runs.command(['clone', from.source, name]);
    let ran: Ran;
    try {
        ran = await runs.run(
            context,
            from.heard === undefined ? command : { ...command, heard: from.heard },
        );
    } catch (error) {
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
// after a failure. Only a successful clone can receive a new identity for subsequent cleanup.
export async function cloned(
    context: Context,
    technology: Technology,
    runs: Runs,
    request: { readonly name: string; readonly from: Cloned; readonly image: boolean },
): Promise<void> {
    const { name, from, image } = request;
    const before = await technology.guests(context);
    if (before.some((guest) => guest.name === name)) {
        throw taken.of(name);
    }
    const failed = await cloning(context, runs, name, from);
    if (failed !== undefined) {
        if (image) {
            throw failed;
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
        await technology.delete(withoutCancel(context), name, receipt);
        return undefined;
    } catch (error) {
        return error;
    } finally {
        await receipt?.release();
    }
}
