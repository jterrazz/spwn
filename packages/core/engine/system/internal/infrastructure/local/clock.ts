import type { KernelClock } from '../../../contract/kernel.ts';

async function timer(at: number, cancelled: AbortSignal | undefined): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const waiting = setTimeout(
        () => {
            resolve(undefined);
        },
        Math.max(0, at - Date.now()),
    );
    const cancel = (): void => {
        clearTimeout(waiting);
        resolve(undefined);
    };
    if (cancelled?.aborted === true) {
        cancel();
    }
    cancelled?.addEventListener('abort', cancel, { once: true });
    try {
        await promise;
    } finally {
        cancelled?.removeEventListener('abort', cancel);
    }
}

// value: the real clock: the runtime's wall and monotonic times, and its timer, whose pending wait is let go at once
// when its signal is aborted.
export const clock: KernelClock = {
    monotonic: () => performance.now(),
    now: () => Date.now(),
    timer: async (at, cancelled) => {
        await timer(at, cancelled);
    },
};
