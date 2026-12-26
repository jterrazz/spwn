import {
    crowded as guestCrowded,
    interrupted as guestInterrupted,
    unlocked as guestUnlocked,
    unaddressed,
} from '../../../../hypervisor/contract/modes.ts';
import { crowded, interrupted, unlocked, unready } from '../../../contract/modes.ts';
import { LateError } from './late.ts';
import { refused } from './refused.ts';
import { is } from './said.ts';

// invariant: a start onto the network the hypervisor refused is said in the words of this brick: a guest it kept off a
// Wi-Fi another runs bridged onto is `machine.crowded`, one macOS refused beside the two it runs `machine.two-macs`, one not read locked down is `machine.unlocked`, one that
// leased no address or did not answer within its boot is `machine.unready`, which says nothing of its lockdown, one an engine left in the middle of its start `machine.interrupted`; any other failure is the hypervisor's own.
export function refusedOnto(name: string, error: unknown): unknown {
    if (is(error, guestCrowded)) {
        return crowded.because(name, error);
    }
    const beside = refused(name, error);
    if (beside !== undefined) {
        return beside;
    }
    if (is(error, guestInterrupted)) {
        return interrupted.of(name);
    }
    const late = LateError.in(error);
    if (late !== undefined || is(error, unaddressed)) {
        return unready.because(name, late ?? error);
    }
    return is(error, guestUnlocked) ? unlocked.because(name, error) : error;
}
