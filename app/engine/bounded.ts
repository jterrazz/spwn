// value: the grace the engine gives what it waits for, in milliseconds, and the wait of the system it is counted on,
// which ends at once when its signal is aborted.
export type Bound = {
    readonly grace: number;
    readonly wait: (ms: number, cancelled?: AbortSignal) => Promise<void>;
};

// value: the grace of an engine handed none, in milliseconds: what the oracle gives a child told to end.
export const endGrace = 5000;

// value: how long a call waits for the engine's turn before it is refused, in milliseconds.
export const turnWait = 60_000;
const readWait = 30_000;
// value: how long a read that plans a file on a guest may take: a role asks the guest one command after another, each a session of its
// own, and a guest just made fetches its apt lists before the first.
const planWait = 90_000;
// value: the two bounds of a read.
export const readBound = { grace: readWait, guest: planWait };

// invariant: work is waited for to its end, or for the grace of the bound and no longer: it answers whether the work
// ended in time. With no bound, the work is waited for whole. What the work is refused with is its own to tell.
export async function within(work: Promise<unknown>, bound: Bound | undefined): Promise<boolean> {
    if (bound === undefined) {
        await work;
        return true;
    }
    const stop = new AbortController();
    let done = false;
    const working = async (): Promise<void> => {
        await work;
        done = true;
    };
    try {
        await Promise.race([working(), bound.wait(bound.grace, stop.signal)]);
    } finally {
        stop.abort();
    }
    return done;
}

// value: what resolves once the signal is aborted, at once when it already is.
export async function aborted(signal: AbortSignal): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    signal.addEventListener(
        'abort',
        () => {
            resolve(undefined);
        },
        { once: true },
    );
    if (signal.aborted) {
        resolve(undefined);
    }
    await promise;
}
