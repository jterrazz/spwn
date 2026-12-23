import { Mode } from '@spwn/core/extension';
import type { Machine } from '@spwn/core/extension';

import { machineFailed, machineOff, machineUnmade } from '../../contract/signins.ts';

type Reasoned = Error & { readonly unwrap: () => unknown };

function reasoned(error: unknown): error is Reasoned {
    return error instanceof Error && 'unwrap' in error && typeof error.unwrap === 'function';
}

// value: what the machine was when the engine refused in place of asking it; none when it was asked, or refused for
// another reason.
function restingOf(error: unknown): Mode['resting'] {
    const reason = reasoned(error) ? error.unwrap() : undefined;
    return reason instanceof Error && 'mode' in reason && reason.mode instanceof Mode
        ? reason.mode.resting
        : undefined;
}

// value: why a command had no answer on a machine: it is stopped, not made yet, or it could not be asked.
export function unanswered(machine: Machine, error: unknown): Error {
    const resting = restingOf(error);
    if (resting === 'stopped') {
        return machineOff.of(machine.name());
    }
    return resting === 'unmade'
        ? machineUnmade.of(machine.name())
        : machineFailed.because(machine.name(), error);
}
