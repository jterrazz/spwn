import { Mode, refused } from '@spwn/core/extension';
import type { Machine } from '@spwn/core/extension';

import { machineFailed, machineOff } from '../../contract/signins.ts';

type Reasoned = Error & { readonly unwrap: () => unknown };

function reasoned(error: unknown): error is Reasoned {
    return error instanceof Error && 'unwrap' in error && typeof error.unwrap === 'function';
}

// value: whether the engine asked the machine nothing because it refused to: the reason inside its failure is then a
// refusal, which a stopped machine alone gives, where a machine that was asked and failed gives a failure.
function isOff(error: unknown): boolean {
    const reason = reasoned(error) ? error.unwrap() : undefined;
    return (
        reason instanceof Error &&
        'mode' in reason &&
        reason.mode instanceof Mode &&
        reason.mode.type === refused
    );
}

// value: why a command had no answer on a machine: it is stopped, or it could not be asked.
export function unanswered(machine: Machine, error: unknown): Error {
    return isOff(error)
        ? machineOff.of(machine.name())
        : machineFailed.because(machine.name(), error);
}
