/**
 * Work the desktop begins where no code can await it, as a press, a line heard or a call to the shell does: each is
 * begun at once and kept until it settles, a failure told to the composition, and `settled` waits for every one begun
 * so far. The composition holds one, and hands it to all that begins work.
 */
export type Work = { readonly begin: Begin; readonly settled: () => Promise<void> };

/** A work begun: it runs at once, and its end is kept. */
export type Begin = (work: () => Promise<unknown>) => void;

/** What the composition is told of a work that failed. */
export type Failed = (error: unknown) => void;

async function told(work: () => Promise<unknown>, failed: Failed): Promise<void> {
    try {
        await work();
    } catch (error) {
        failed(error);
    }
}

// invariant: a work runs from the moment it is begun; what is kept is its end, which leaves the set once the work
// settled, a turn after it was put in, so it is never taken out before it is kept. A work that fails is told to
// `failed`, never dropped.
export function working(failed: Failed): Work {
    const running = new Set<Promise<void>>();
    return {
        begin: (work) => {
            const ending = told(work, failed);
            const held: { kept?: Promise<void> } = {};
            const forgotten = async (): Promise<void> => {
                await ending;
                if (held.kept !== undefined) {
                    running.delete(held.kept);
                }
            };
            held.kept = forgotten();
            running.add(held.kept);
        },
        settled: async () => {
            await Promise.all(running);
        },
    };
}
