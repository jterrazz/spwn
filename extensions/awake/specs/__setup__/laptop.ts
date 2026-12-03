import { newMachine, systemOf } from '@spwn/core/engine/extensiontest';
import type { Machine as Held, System } from '@spwn/core/engine/extensiontest';
import type { Context, Machine, Ran, Rooted } from '@spwn/core/extension';
import { defineSystem, macos } from '@spwn/test/double';

import { awake } from '../../extension.ts';

export const batt = 'pmset -g batt';
export const clock = 'date -u +%Y-%m-%dT%H:%M:%SZ';

// value: the moment of every ground, read from the Mac's own clock.
export const moment = new Date(macos.ground.moment ?? '');

function said(at: Date): string {
    return at.toISOString().replace(/\.\d{3}Z$/u, 'Z');
}

// value: a Mac with a battery at that charge, drawing from it or from its adapter, its clock that many minutes past
// the moment of every ground.
export function laptop(percent: number, unplugged: boolean, later = 0): System {
    return systemOf(
        defineSystem({
            ...macos,
            ground: {
                ...macos.ground,
                moment: said(new Date(moment.getTime() + later * 60_000)),
                power: { battery: true, onBattery: unplugged, percent },
            },
        }),
    );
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
                await new Promise<void>((ended) => {
                    context.signal.addEventListener('abort', () => {
                        ended();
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
