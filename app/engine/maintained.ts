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

// value: the engine taken by a work of its own beat: the turn and the images, or one machine for a start it makes
// itself.
// invariant: the engine's own start takes and lends what a person's start does, so no act on another machine waits for
// it.
export function maintenance(context: Context, one: One, now: () => number = () => 0): Context {
    const store = [turn, steps, images].map(exclusive);
    const maintained = withMaintenance(
        context,
        () => one.tried(store, 'engine.beat', now())?.release,
    );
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
