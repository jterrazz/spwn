import { steppingOn } from '@spwn/core/kernel/call/stepping';
import { withMaintenance, withTurns } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { One } from './guarded.ts';
import { beaten } from './held.ts';
import { exclusive, guest, images, shared, steps, turn } from './keys.ts';
import { stepping } from './lent.ts';

// value: the clock's beat of a machine, skipped while an act holds it.
export function beat(one: One, machine: string): (() => void) | undefined {
    return one.tried(beaten(machine), 'engine.beat')?.release;
}

// value: the engine taken by a work of its own beat, under the words an act that waits for it is told: the guests it
// names, or the turn and the images whole, or one machine for a start or a removal it makes itself.
// invariant: a work that names its guests holds them alone, the image store shared, so an act on any other never waits
// for it. The whole is held for a moment only, which nobody is told to wait for.
// invariant: the engine's own start takes and lends what a person's start does, so no act on another machine waits for
// it.
export function maintenance(context: Context, one: One, now: () => number = () => 0): Context {
    const store = [turn, steps, images].map(exclusive);
    const maintained = withMaintenance(context, (guests, gives) => {
        const name = 'Spwn’s own clean-up';
        if (guests === undefined || guests.length === 0) {
            return one.tried(store, name, now(), () => true)?.release;
        }
        const keys = [...guests.map((id) => exclusive(guest(id))), shared(images)];
        return one.tried(keys, name, now(), gives)?.release;
    });
    return withTurns(maintained, (asked, id, work) => {
        const keys = [exclusive(turn), exclusive(guest(id)), shared(steps)];
        const taken = one.tried(keys, work, now());
        return (
            taken && {
                context: steppingOn(asked, stepping(taken.lend)),
                release: taken.release,
            }
        );
    });
}
