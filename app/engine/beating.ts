import type { Context } from '@spwn/core/kernel/confirmation/context';

import { tracked, write } from './serve.ts';
import type { Log } from './serve.ts';

// value: the milliseconds the engine waits, once open, before its first beat.
export const firstBeat = 1000;

// value: the clock the process holds: its moment in milliseconds, and a wait that ends at once once its signal is.
export type Ticking = {
    readonly now: () => number;
    readonly wait: (ms: number, cancelled?: AbortSignal, reason?: string) => Promise<void>;
};

// value: the log of a run that keeps none.
const unlogged: Log = { write: () => undefined };

// invariant: while the engine runs it sleeps from one beat to the next, `every` on the clock of the process, and
// wakes for nothing between: no job may be due sooner. Each beat is told the moment it was ticked at, and is never
// waited for before the next, so a machine that hangs holds no other back. A Mac that slept gets one beat as it wakes,
// and none of those it slept through. Once the context ends, no beat starts, and the run ends once every beat it
// started ended. No beats tick nothing. What a beat tells of a job that failed or was cut is a line of the engine's
// log, about the beat, at the clock's moment.
export async function beating(
    context: Context,
    beats:
        | undefined
        | {
              // value: the milliseconds from one beat to the next.
              readonly every: number;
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
    for (let wait = firstBeat; ; wait = beats.every) {
        await clock.wait(wait, context.signal, 'beat');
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
