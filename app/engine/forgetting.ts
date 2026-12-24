import { FailureError } from '@spwn/core/kernel/failure/failure';

// invariant: the engine's start gives back the rights a killed child of a plan may have left by what the engine hands
// it, once, and runs nothing when it hands nothing, as it does while no plan with an admin step runs on This Mac. It
// answers whether anything ran.
// value: it runs at every start that is handed one, since an engine killed with its child leaves nothing that says a
// ticket was held, and on a terminal the ticket outlives the process that took it. `sudo -k` asks no password.
export async function forgetting<Kernel>(
    forget: ((kernel: Kernel) => Promise<void>) | undefined,
    kernel: Kernel,
): Promise<boolean> {
    if (forget === undefined) {
        return false;
    }
    await forget(kernel);
    return true;
}

// invariant: before anything, the engine gives back once the rights of an administrator a killed child of a plan may
// have left, by what it is handed; a failure it is refused with refuses the start, and anything else it throws passes
// on as it is. Handed nothing, it gives back nothing.
export async function forgotten(
    forget: (() => Promise<void>) | undefined,
): Promise<FailureError | undefined> {
    try {
        await forget?.();
        return undefined;
    } catch (error) {
        if (error instanceof FailureError) {
            return error;
        }
        throw error;
    }
}
