import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Settle } from './spaces.ts';

// invariant: what an engine that died left is settled by the beat, so never before the engine opened, and no call waits
// for it to be tried. It runs once at a time and ends for good once it answers true. One that could not be tried,
// or that failed, is asked again at the next beat, and a failure is told. A try says no act:
// what it settles says its own.
export function settling(settle: Settle | undefined) {
    let done = settle === undefined;
    let asking = false;
    return async (context: Context, _at: number, tell: (said: string) => void): Promise<void> => {
        if (done || asking || settle === undefined) {
            return;
        }
        asking = true;
        try {
            done = await settle(context, tell);
        } catch (error) {
            const cause = error instanceof Error ? error.message : String(error);
            tell(`what an earlier engine left could not be settled: ${cause}`);
        } finally {
            asking = false;
        }
    };
}
