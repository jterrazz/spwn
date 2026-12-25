import type { Context } from '../../../../kernel/confirmation/context.ts';
import { doing } from '../../../../kernel/confirmation/doing.ts';
import type { Settle } from './spaces.ts';

// value: the acts on images whose end a try settles, as they would have said it.
const ends = ['images.build', 'images.update'];

// value: the milliseconds before one that failed is asked again.
const againAfter = 60_000;

// invariant: what an engine that died left is settled by the beat, so never before the engine opened, and no call waits
// for it to be tried. It runs once at a time and ends for good once it answers true. One that could not be tried is
// asked again at the next tick, one that failed is told and asked again a minute later.
export function settling(settle: Settle | undefined) {
    let done = settle === undefined;
    let next = Number.NEGATIVE_INFINITY;
    return async (context: Context, at: number, tell: (said: string) => void): Promise<void> => {
        if (done || at < next || settle === undefined) {
            return;
        }
        next = Number.POSITIVE_INFINITY;
        try {
            done = await doing(context, ends, async () => await settle(context, tell));
            next = at;
        } catch (error) {
            next = at + againAfter;
            const cause = error instanceof Error ? error.message : String(error);
            tell(`what an earlier engine left could not be settled: ${cause}`);
        }
    };
}
