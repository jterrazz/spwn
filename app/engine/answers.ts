// value: how long a dial to the engine's socket may take before its bound alone tells it, the Go's `net.DialTimeout`
// of one second.
export const dialBound = 1000;

// value: how a socket is dialled: a connection that opens, which the asker then ends.
export type Dial = (path: string) => Promise<{ readonly end: () => void }>;

// value: a wait of so many milliseconds on the system's clock, which ends at once when its signal is aborted.
export type Wait = (ms: number, cancelled?: AbortSignal) => Promise<void>;

async function opened(path: string, dial: Dial): Promise<boolean> {
    try {
        const connection = await dial(path);
        connection.end();
        return true;
    } catch {
        return false;
    }
}

async function late(wait: Wait, bound: number, cancelled: AbortSignal): Promise<boolean> {
    await wait(bound, cancelled);
    return true;
}

// invariant: a socket answers when a dial to it opens, and does not when the dial fails. A dial that does neither
// within the bound counts as an answer, so a socket slow to accept, maybe another engine's, is never taken away; a
// connection that opens late is still ended. The wait of the bound is let go once the dial is told.
export async function answers(
    path: string,
    asked: { readonly bound?: number; readonly dial: Dial; readonly wait: Wait },
): Promise<boolean> {
    const told = new AbortController();
    try {
        return await Promise.race([
            opened(path, asked.dial),
            late(asked.wait, asked.bound ?? dialBound, told.signal),
        ]);
    } finally {
        told.abort();
    }
}
