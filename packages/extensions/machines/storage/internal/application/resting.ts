import { Mode, pasted, program } from '@spwn/core/extension';
import type { Context, Finding, Machine } from '@spwn/core/extension';

import { cacheFolder } from '../../contract/acts.ts';
import { machineUnmade, unreadable } from '../../contract/storage.ts';

// value: what a machine was when the engine refused in place of asking it, as the refusal or the reason in it says;
// none when it was asked, or refused for another reason.
export function restingOf(error: unknown): Mode['resting'] {
    let said: unknown = error;
    while (said instanceof Error) {
        if ('mode' in said && said.mode instanceof Mode && said.mode.resting !== undefined) {
            return said.mode.resting;
        }
        const inner: unknown = 'unwrap' in said ? said.unwrap : undefined;
        said = typeof inner === 'function' ? inner.call(said) : undefined;
    }
    return undefined;
}

// value: whether a refusal of this extension is that of a machine not made yet.
export function isUnmade(error: unknown): boolean {
    return error instanceof Error && 'mode' in error && error.mode === machineUnmade;
}

// value: why a command of a machine had no answer: it is not made yet, or it could not be read.
export function unanswered(machine: Machine, subject: string, error: unknown): Error {
    return machine.guest() && restingOf(error) === 'unmade'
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
