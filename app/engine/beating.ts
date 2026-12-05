import type { Context } from '@spwn/core/kernel/confirmation/context';

import { tracked } from './serve.ts';

// value: how often the engine ticks its beats, in milliseconds: every second, as the oracle's engine stepped
// (`E/engine/process/engine.go:310`), so a machine watched every 2 s is beaten on time.
export const tickEvery = 1000;

// value: the clock the process holds: its moment in milliseconds, and a wait that ends at once once its signal is.
export type Ticking = {
    readonly now: () => number;
    readonly wait: (ms: number, cancelled?: AbortSignal) => Promise<void>;
};

// invariant: while the engine runs, its beats are ticked every `tickEvery` on the clock of the process, each told the
// moment it was ticked at; a tick is never waited for before the next, so a machine that hangs holds no other back.
// Once the context ends, no tick starts, and the run ends once every tick it started ended. No beats tick nothing.
export async function beating(
    context: Context,
    beats: undefined | { readonly tick: (context: Context, at: number) => Promise<void> },
    clock: Ticking,
): Promise<void> {
    if (beats === undefined) {
        return;
    }
    const started = new Set<Promise<void>>();
    for (;;) {
        await clock.wait(tickEvery, context.signal);
        if (context.signal.aborted) {
            break;
        }
        const at = clock.now();
        tracked(started, async () => {
            await beats.tick(context, at);
        });
    }
    await Promise.all(started);
}
