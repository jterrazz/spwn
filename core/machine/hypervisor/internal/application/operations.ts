import type { Context } from '../../../../kernel/confirmation/context.ts';
import { current, matches } from '../../contract/hypervisor.ts';
import type { Expected, Made, Receipt } from '../../contract/hypervisor.ts';
import { missing, unstopped } from '../../contract/modes.ts';
import type { Technology } from './gateway/technology.ts';
import { boots } from './opened.ts';

const stopTries = 3;

export async function running(
    technology: Technology,
    context: Context,
    name: string,
): Promise<boolean> {
    const guests = await technology.guests(context);
    const found = guests.find((guest) => guest.name === name);
    if (found === undefined) {
        throw missing.of(name);
    }
    return found.running;
}

// invariant: the stop can be retried only on the same guest. A replacement found stopped
// after a refusal does not establish that the original was stopped.
export async function halt(
    technology: Technology,
    context: Context,
    name: string,
    expected?: Expected,
): Promise<void> {
    let asked: unknown;
    for (let tried = 0; tried < stopTries; tried += 1) {
        if (expected !== undefined && !(await current(technology, context, name, expected))) {
            throw new Error('The guest changed before stop.');
        }
        asked = undefined;
        try {
            await technology.stop(context, name, expected);
        } catch (error) {
            asked = error;
        }
        if (!(await running(technology, context, name))) {
            if (
                typeof expected === 'object' &&
                !(await matches(technology, context, name, expected))
            ) {
                throw new Error('The guest changed during stop.');
            }
            return;
        }
    }
    throw asked === undefined ? unstopped.of(name) : unstopped.because(name, asked);
}

// invariant: an image operation cannot forget boot evidence for a name it failed to acquire.
export async function made(
    technology: Technology,
    context: Context,
    name: string,
    request: {
        readonly clone: () => Promise<Made>;
        readonly drop: () => Promise<void>;
        readonly image: boolean;
    },
): Promise<Made> {
    if (!request.image) {
        await request.drop();
        return await request.clone();
    }
    const result = await request.clone();
    try {
        if (!result.receipt || !(await matches(technology, context, name, result.receipt))) {
            throw new Error('The image clone has no matching receipt.');
        }
        await request.drop();
        return result;
    } catch (error) {
        await result.receipt?.release();
        throw error;
    }
}

export async function bootBuild(
    technology: Technology,
    context: Context,
    name: string,
    receipt: Receipt,
): Promise<void> {
    if (!(await matches(technology, context, name, receipt))) {
        throw new Error('The build guest changed before boot.');
    }
    await boots(name, technology.boot(context, name, []));
    if (!(await matches(technology, context, name, receipt))) {
        throw new Error('The build guest changed during boot.');
    }
}
