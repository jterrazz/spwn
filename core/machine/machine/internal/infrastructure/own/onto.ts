import {
    crowded as guestCrowded,
    interrupted as guestInterrupted,
    unlocked as guestUnlocked,
    unaddressed,
} from '../../../../hypervisor/contract/modes.ts';
import { crowded, interrupted, unlocked } from '../../../contract/modes.ts';
import { is } from './said.ts';

// invariant: a start onto the network the hypervisor refused is said in the words of this brick: a guest it kept off a
// Wi-Fi another runs bridged onto is `machine.crowded`, one not read locked down or that leased no address behind the
// Mac is `machine.unlocked`, one an engine left in the middle of its start `machine.interrupted`; any other failure is the hypervisor's own.
export function refusedOnto(name: string, error: unknown): unknown {
    if (is(error, guestCrowded)) {
        return crowded.because(name, error);
    }
    if (is(error, guestInterrupted)) {
        return interrupted.of(name);
    }
    return is(error, guestUnlocked) || is(error, unaddressed)
        ? unlocked.because(name, error)
        : error;
}
