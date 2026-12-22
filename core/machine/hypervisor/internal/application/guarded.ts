import type { Context } from '../../../../kernel/confirmation/context.ts';
import { interrupted, unstopped } from '../../contract/modes.ts';
import type { Technology } from './gateway/technology.ts';
import { withoutCancel } from './opened.ts';
import { halt, running } from './operations.ts';

// value: whether the guest runs no more and nothing this engine started can bring it up; it is stopped if it runs.
async function quieted(technology: Technology, context: Context, name: string): Promise<boolean> {
    try {
        if (technology.quiet !== undefined) {
            return await technology.quiet(context, name);
        }
        if (await running(technology, context, name)) {
            await halt(technology, context, name);
        }
        return true;
    } catch {
        return false;
    }
}

export async function unsettled(
    technology: Technology,
    context: Context,
    name: string,
): Promise<void> {
    if ((await technology.pending?.held(context, name)) === true) {
        throw interrupted.of(name);
    }
}

// invariant: a private boot is reserved before it is asked, so an engine that dies in its middle leaves the doubt
// written. Every other end settles it here: the last boot stood, nothing was booted, or the guest is seen stopped.
// Only a guest that could not be seen stopped keeps the reservation. A reservation that could not be removed never
// fails a machine that started: the next start names the command that settles it.
export async function guarded(
    context: Context,
    technology: Technology,
    name: string,
    act: (booting: () => void) => Promise<void>,
): Promise<void> {
    const release = await technology.pending?.reserve(context, name);
    const released = async (): Promise<void> => {
        await release?.().catch(() => undefined);
    };
    let booted = false;
    try {
        await act(() => {
            booted = true;
        });
    } catch (error) {
        if (!release || !booted || (await quieted(technology, withoutCancel(context), name))) {
            await released();
        }
        throw error;
    }
    await released();
}

// invariant: the doubt an engine left is settled by its owner's stop alone, once the guest is seen stopped.
export async function settled(
    technology: Technology,
    context: Context,
    name: string,
): Promise<void> {
    if ((await technology.pending?.held(context, name)) !== true) {
        return;
    }
    if (!(await quieted(technology, context, name))) {
        throw unstopped.of(name);
    }
    await technology.pending?.settle(context, name);
}
