/**
 * Work the desktop begins where no code can await it, as a press, a line heard or a call to the shell does: each is
 * begun at once and kept until it settles, however it settles, and `settled` waits for every one begun so far.
 */
export type Work = { readonly begin: Begin; readonly settled: () => Promise<void> };

/** A work begun: it runs at once, and its end is kept. */
export type Begin = (work: () => Promise<unknown>) => void;

async function quietly(work: () => Promise<unknown>): Promise<void> {
    try {
        await work();
    } catch {
        return;
    }
}

// invariant: a work runs from the moment it is begun; what is kept is its end, which leaves the set once the work
// settled, a turn after it was put in, so it is never taken out before it is kept.
export function working(): Work {
    const running = new Set<Promise<void>>();
    return {
        begin: (work) => {
            const ending = quietly(work);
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
