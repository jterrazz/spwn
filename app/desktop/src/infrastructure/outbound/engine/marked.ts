import { UNMARKED } from '../../../application/gateway/engine.ts';
import type { MarkedRead, Marking } from '../../../application/gateway/engine.ts';
import { heardOnce } from './watched.ts';
import type { Failure, Told, Transport } from './watched.ts';

// value: the failure of the marker, the one refused or one it holds, found by its code alone.
function unmarkedIn(failure: Failure | undefined): Failure | undefined {
    if (failure === undefined || failure.code === UNMARKED) {
        return failure;
    }
    return unmarkedIn(failure.holds);
}

// invariant: whether this account holds the marker is keyed on the code of the engine's refusal, never on its words:
// `unmarked`, in the sentence of that refusal, only when it is `machine.unmarked` or holds it; `marked` only when the
// machines were listed; anything else says neither (plan amendment 156, QA-FINAL's R7).
function markingOf(told: Told): Marking | undefined {
    if (told.kind === 'answer') {
        return { state: 'marked' };
    }
    if (told.kind !== 'failure') {
        return undefined;
    }
    const unmarked = unmarkedIn(told.failure);
    return unmarked === undefined ? undefined : { state: 'unmarked', why: unmarked.when };
}

/** Whether this account holds the owner's marker, asked once per read by `machines.list`, a read with no word. */
export function markedOf(transport: Transport): MarkedRead {
    return (heard) =>
        heardOnce(transport, { call: 'machines.list', input: {}, word: {} }, (told) => {
            heard(markingOf(told));
        });
}
