import { exclusiveMaintenance, withCancel } from './context.ts';
import type { Context } from './context.ts';

// value: what a work of the engine's own does while it holds guests: it reads in `reading`, which ends once an act asks
// for one of them, and changes something by `writing` alone, which begins nothing once an act asked.
export type Yielding = {
    readonly reading: Context;
    readonly writing: (write: () => Promise<void>) => Promise<void>;
};

// invariant: a work of the engine's own gives way: an act that asks for a guest it holds ends what it reads at once, and
// waits at most for the one write under way, which is never cut in its middle. It answers whether the work ended: false
// when something else held a guest, or when it gave way, and it is then asked again.
export async function yielding(
    context: Context,
    guests: readonly string[],
    work: (held: Yielding) => Promise<void>,
): Promise<boolean> {
    const [reading, cut] = withCancel(context);
    const at = { asked: false, writes: false };
    const release = exclusiveMaintenance(context, guests, () => {
        at.asked = true;
        if (!at.writes) {
            cut();
        }
        return !at.writes;
    });
    if (release === undefined) {
        return false;
    }
    const writing = async (write: () => Promise<void>): Promise<void> => {
        reading.signal.throwIfAborted();
        at.writes = true;
        try {
            await write();
        } finally {
            at.writes = false;
            if (at.asked) {
                cut();
            }
        }
    };
    try {
        await work({ reading, writing });
        return true;
    } catch (error) {
        if (at.asked && !context.signal.aborted) {
            return false;
        }
        throw error;
    } finally {
        release();
    }
}
