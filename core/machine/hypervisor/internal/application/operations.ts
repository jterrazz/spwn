import type { Context } from '../../../../kernel/confirmation/context.ts';
import { behind, bridged, current, review, verified } from '../../contract/hypervisor.ts';
import type { Expected, Hypervisor, Made, Network, Receipt } from '../../contract/hypervisor.ts';
import { LeftError } from '../../contract/left.ts';
import { missing, unstopped } from '../../contract/modes.ts';
import type { Technology } from './gateway/technology.ts';
import { boots, withoutCancel } from './opened.ts';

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

// invariant: only ordinary machine calls repeat stop. Image verification never repeats a command.
export async function halt(
    technology: Technology,
    context: Context,
    name: string,
    expected?: Expected,
): Promise<void> {
    if (typeof expected === 'object') {
        await verified(technology, context, name, { receipt: expected, running: true });
        await technology.stop(context, name, expected);
        await verified(technology, context, name, { receipt: expected, running: false });
        return;
    }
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
    const { receipt } = result;
    if (!receipt) {
        throw review(name);
    }
    try {
        await verified(technology, context, name, { receipt, running: false });
        await request.drop();
        return result;
    } catch (error) {
        const undo = withoutCancel(context);
        try {
            await verified(technology, undo, name, { receipt, running: false });
            await technology.delete(undo, name, receipt);
        } catch {
            throw new LeftError(name, { cause: error, identity: receipt.identity });
        } finally {
            await receipt.release();
        }
        throw error;
    }
}

export async function bootBuild(
    technology: Technology,
    context: Context,
    name: string,
    receipt: Receipt,
): Promise<void> {
    await verified(technology, context, name, { receipt, running: false });
    await boots(name, technology.boot(context, name, []));
    await verified(technology, context, name, { receipt, running: true });
}

// invariant: the network the guest runs on is asked first, and it alone is waited for: a guest behind the Mac is never
// looked for on the network before its lease is read. The other is read once, as it stands. A guest whose network is
// not known is asked for on the network first, since a run behind the Mac leaves a lease that outlives it.
export async function addressed(
    technology: Technology,
    context: Context,
    guest: { readonly name: string; readonly on?: Network | undefined; readonly wait: number },
): Promise<string> {
    const { name, on, wait } = guest;
    const [first, other] = on === behind ? [behind, bridged] : [bridged, behind];
    const found = await technology.address(context, name, first, wait);
    return found === '' ? await technology.address(context, name, other, 0) : found;
}

// invariant: a delete told which guest it removes checks it is that one, stopped, before anything is asked.
export async function removable(
    opened: Pick<Hypervisor, 'guests' | 'identity'>,
    context: Context,
    name: string,
    expected?: Expected,
): Promise<void> {
    if (typeof expected === 'object') {
        await verified(opened, context, name, { receipt: expected, running: false });
    } else if (expected !== undefined) {
        const guest = await current(opened, context, name, expected);
        if (guest?.running !== false || context.signal.aborted) {
            throw new Error('The guest changed before removal.');
        }
    }
}
