import { pasted, program, restingOf } from '@spwn/core/extension';
import type { Context, Finding, Machine } from '@spwn/core/extension';

import { cacheFolder } from '../../contract/acts.ts';
import { machineOff, machineUnmade, unreadable } from '../../contract/storage.ts';

// value: whether a refusal of this extension is that of a machine not made yet.
export function isUnmade(error: unknown): boolean {
    return error instanceof Error && 'mode' in error && error.mode === machineUnmade;
}

// value: why a command of a machine had no answer: it is stopped, not made yet, or it could not be read.
export function unanswered(machine: Machine, subject: string, error: unknown): Error {
    const resting = machine.guest() ? restingOf(error) : undefined;
    if (resting === 'stopped') {
        return machineOff.of(machine.name());
    }
    return resting === 'unmade'
        ? machineUnmade.of(machine.name())
        : unreadable.because(subject, error);
}

// value: why a machine names no system: one not made yet has none, and the door of its home says so with no command
// run there; any other is unreadable.
export async function nameless(context: Context, machine: Machine): Promise<Error> {
    const why = unreadable.of(`${machine.name()}: its facts name no system`);
    if (!machine.guest()) {
        return why;
    }
    try {
        const home = await machine.home(context);
        await home.identity(context, cacheFolder);
    } catch (error) {
        return restingOf(error) === 'unmade' ? machineUnmade.of(machine.name()) : why;
    }
    return why;
}

// value: what the check of a machine not made yet finds: that alone, and the commands that make it.
export function unborn(machine: Machine): Finding {
    const name = pasted(machine.name());
    return {
        repair: `wait until it is made; if its make failed, run \`${program} machines delete ${name}\`, then \`${program} machines create ${name}\``,
        says: `${machine.name()} is not made yet`,
    };
}
