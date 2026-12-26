import { Mode } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import {
    machineFailed,
    machineOff,
    machineUnmade,
    signInCancelled,
} from '../../contract/signins.ts';

type Reasoned = Error & { readonly unwrap: () => unknown };

function reasoned(error: unknown): error is Reasoned {
    return error instanceof Error && 'unwrap' in error && typeof error.unwrap === 'function';
}

// value: the declared ways a call failed, the last said first, down to what began it.
export function modesOf(error: unknown): readonly Mode[] {
    const found: Mode[] = [];
    for (let at = error; at instanceof Error; at = reasoned(at) ? at.unwrap() : undefined) {
        if ('mode' in at && at.mode instanceof Mode) {
            found.push(at.mode);
        }
    }
    return found;
}

// value: what the machine was when the engine refused in place of asking it, if it did.
export function restingOf(error: unknown): Mode['resting'] {
    return modesOf(error).find((one) => one.resting !== undefined)?.resting;
}

// value: why a sign-in ended: its cancel, when that is all that broke it.
export function endedBy(context: Context, on: string, error: unknown): unknown {
    return context.signal.aborted && modesOf(error)[0] === machineFailed
        ? signInCancelled.of(on)
        : error;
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
