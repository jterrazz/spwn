import type { Context } from '@spwn/core/kernel/confirmation/context';

import { tracked, write } from './serve.ts';
import type { Log } from './serve.ts';

// value: how often the engine ticks its beats, in milliseconds: every second, as the oracle's engine stepped
// (`E/engine/process/engine.go:310`), so a machine watched every 2 s is beaten on time.
export const tickEvery = 1000;

// value: the clock the process holds: its moment in milliseconds, and a wait that ends at once once its signal is.
export type Ticking = {
    readonly now: () => number;
    readonly wait: (ms: number, cancelled?: AbortSignal) => Promise<void>;
};

// value: the log of a run that keeps none.
const unlogged: Log = { write: () => undefined };

// invariant: while the engine runs, its beats are ticked every `tickEvery` on the clock of the process, each told the
// moment it was ticked at; a tick is never waited for before the next, so a machine that hangs holds no other back.
// Once the context ends, no tick starts, and the run ends once every tick it started ended. No beats tick nothing. What
// a tick tells of a job that failed or was cut is a line of the engine's log, about the beat, at the clock's moment.
export async function beating(
    context: Context,
    beats:
        | undefined
        | {
              readonly tick: (
                  context: Context,
                  at: number,
                  tell: (said: string) => void,
              ) => Promise<void>;
          },
    clock: Ticking,
    log: Log = unlogged,
): Promise<void> {
    if (beats === undefined) {
        return;
    }
    const started = new Set<Promise<void>>();
    const tell = (says: string): void => {
        write(log, clock.now(), { about: 'beat', says });
    };
    for (;;) {
        await clock.wait(tickEvery, context.signal);
        if (context.signal.aborted) {
            break;
        }
        const at = clock.now();
        tracked(started, async () => {
            await beats.tick(context, at, tell);
        });
    }
    await Promise.all(started);
}
