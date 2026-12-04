import type { Acted } from '../../../application/gateway/engine.ts';
import { first } from '../../../application/navigation/state.ts';
import type { Calling } from './reached.ts';

// value: the calls whose thing is gone once done, so the page that showed it has nothing left to open: a machine
// value: deleted takes the window back to the Overview of Machine (plan amendment 140 (a), QA-REAL part 3's R12).
const LEAVES: ReadonlySet<string> = new Set(['machines.delete']);

/** The page a call done opens: the one it made to look at, or the Overview of Machine once its thing is gone. */
export function openedBy(action: Calling, outcome: Acted): string | undefined {
    if (outcome.state !== 'done') {
        return undefined;
    }
    return outcome.opens ?? (LEAVES.has(action.call) ? first('machine') : undefined);
}
