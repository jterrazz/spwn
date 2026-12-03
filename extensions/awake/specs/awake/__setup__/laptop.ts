import { newMachine, systemOf } from '@spwn/core/engine/extensiontest';
import type { Machine as Held, System } from '@spwn/core/engine/extensiontest';
import type { Context, Machine, Ran, Rooted } from '@spwn/core/extension';
import { defineSystem, macos, settled } from '@spwn/test/double';

import { awake } from '../../../extension.ts';
import { Awake } from '../../../internal/application/awake.ts';

// value: how a proof ends: the refusals of the emulated systems it left unread, `settled` when there are none; a
// refusal the proof expects is read so, and named whole.
export function ended(): string {
    try {
        settled();
        return 'settled';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: the use cases with each hold run in the call that asked it, so a proof reads them in order.
export function kept(): Awake {
    const a = new Awake();
    a.start = async (holding) => {
        await holding();
    };
    return a;
}

// value: what a promise answered, or the message of its refusal.
export async function refusal(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: whether a hold was let go: its context ended.
export function letGo(context: Context | undefined): boolean {
    return context?.signal.aborted === true;
}

// value: when each hold started: `started` says one did, and `next` waits for the next.
export function starts(): { readonly next: () => Promise<void>; readonly started: () => void } {
    let begun: (() => void) | undefined;
    const fresh = async (): Promise<void> => {
        await new Promise<void>((resolve) => {
            begun = resolve;
        });
    };
    let waiting = fresh();
    return {
        next: async () => {
            await waiting;
            waiting = fresh();
        },
        started: () => {
            begun?.();
        },
    };
}

// value: the line of the port of root as the lid is held, and as it is let sleep again.
export const holdingLid = [
    'asked: pmset -a disablesleep 1',
    'root: pmset -a disablesleep 1',
    'ended',
];
export const freeingLid = [
    'asked: pmset -a disablesleep 0',
    'root: pmset -a disablesleep 0',
    'ended',
];

// value: the words of a keep-awake for that term, with the lid closed or on battery when said.
export function term(
    words: string,
    more: { readonly battery?: boolean; readonly lid?: boolean } = {},
): {
    readonly battery: string;
    readonly for: string;
    readonly lid: string;
} {
    return {
        battery: more.battery === true ? 'true' : '',
        for: words,
        lid: more.lid === true ? 'true' : '',
    };
}

export const batt = 'pmset -g batt';
export const clock = 'date -u +%Y-%m-%dT%H:%M:%SZ';

// value: the moment of every ground, read from the Mac's own clock.
export const moment = new Date(macos.ground.moment ?? '');

// value: the moment that many minutes past the moment of every ground.
export function at(minutes: number): Date {
    return new Date(moment.getTime() + minutes * 60_000);
}

function said(when: Date): string {
    return when.toISOString().replace(/\.\d{3}Z$/u, 'Z');
}

// value: a Mac with a battery at that charge, drawing from it or from its adapter, its clock that many minutes past
// the moment of every ground.
export function laptop(percent: number, unplugged: boolean, later = 0): System {
    const when = said(at(later));
    const ground = {
        ...macos.ground,
        moment: when,
        power: { battery: true, onBattery: unplugged, percent },
    };
    return systemOf(defineSystem({ ...macos, ground }));
}

export function desktop(): System {
    return systemOf(macos);
}

// value: a machine whose holds are watched: the context each `caffeinate` was run with, so a proof sees it let go;
// told to, each hold lasts until its context ends, as `caffeinate` does on a real Mac, and says when it started.
export type Watched = Machine & {
    readonly holds: Context[];
    readonly held: Held;
    readonly ran: string[];
};

export function watched(
    held: Held,
    how: { readonly lasting?: boolean; readonly started?: () => void } = {},
): Watched {
    const holds: Context[] = [];
    const run = async (context: Context, ...command: readonly string[]): Promise<Ran> => {
        if (command[0] === 'caffeinate') {
            holds.push(context);
        }
        const ran = await held.run(context, ...command);
        if (command[0] === 'caffeinate' && how.lasting === true) {
            how.started?.();
            if (!context.signal.aborted) {
                await new Promise<void>((resolve) => {
                    context.signal.addEventListener('abort', () => {
                        resolve();
                    });
                });
            }
        }
        return ran;
    };
    return {
        configuration: held.configuration,
        engine: held.engine,
        entries: held.entries,
        guest: held.guest,
        held,
        history: held.history,
        holds,
        home: held.home,
        installed: held.installed,
        name: held.name,
        ran: held.ran,
        read: held.read,
        remember: held.remember,
        remove: held.remove,
        root: held.root,
        run,
        turn: held.turn,
        turnedOn: held.turnedOn,
    };
}

export function on(system: System): Watched {
    return watched(newMachine('mac', awake()).on(system));
}

// value: a machine whose port of root refuses the plan that holds the lid once told to, and gives every other.
export function refusing(base: Watched, refuses: () => boolean, plan: string): Watched {
    return {
        ...base,
        root: async (context: Context, name: string): Promise<Rooted> => {
            if (name === plan && refuses()) {
                throw new Error('the owner did not give the rights');
            }
            return await base.root(context, name);
        },
    };
}
