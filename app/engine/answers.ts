// value: how long a dial to the engine's socket may take before its bound alone tells it, the Go's `net.DialTimeout`
// of one second.
export const dialBound = 1000;

// value: how a socket is dialled: a connection that opens, which the asker then ends.
export type Dial = (path: string) => Promise<{ readonly end: () => void }>;

const connected: Dial = async (path) =>
    await Bun.connect({ socket: { data: () => undefined }, unix: path });

async function opened(path: string, dial: Dial): Promise<boolean> {
    try {
        const connection = await dial(path);
        connection.end();
        return true;
    } catch {
        return false;
    }
}

// invariant: a socket answers when a dial to it opens, and does not when the dial fails. A dial that does neither
// within the bound counts as an answer, so a socket slow to accept, maybe another engine's, is never taken away; a
// connection that opens late is still ended.
export async function answers(
    path: string,
    dial: Dial = connected,
    bound: number = dialBound,
): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<boolean>((resolve) => {
        timer = setTimeout(() => {
            resolve(true);
        }, bound);
    });
    try {
        return await Promise.race([opened(path, dial), late]);
    } finally {
        clearTimeout(timer);
    }
}
