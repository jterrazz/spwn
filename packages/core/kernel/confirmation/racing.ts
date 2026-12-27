// value: what a wait answers, or nothing once the signal ended first.
// invariant: its listener goes with the wait. A promise of the signal's end shared by the waits of a loop would hold
// what each of them answered for as long as the signal lives.
export async function unlessEnded<T>(
    signal: AbortSignal,
    waiting: Promise<T>,
): Promise<T | undefined> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const leave = (): void => {
        resolve(undefined);
    };
    signal.addEventListener('abort', leave, { once: true });
    if (signal.aborted) {
        leave();
    }
    try {
        return await Promise.race([promise, waiting]);
    } finally {
        signal.removeEventListener('abort', leave);
    }
}
