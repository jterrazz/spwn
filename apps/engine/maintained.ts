import { steppingOn } from '@spwn/core/kernel/call/stepping';
import { withMaintenance, withTurns } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { One } from './guarded.ts';
import { exclusive, guest, images, shared, steps, turn, used } from './keys.ts';
import { stepping } from './lent.ts';

// value: the engine taken by a work of its own beat, under the words an act that waits for it is told: the guests it
// names, or the turn and the images whole, or one machine for a start or a removal it makes itself.
// invariant: a work that names its guests holds them alone, the image store shared, so an act on any other never waits
// for it but the claim of a machine made from one, which reads its image once it is gone and fetches it. The whole is
// held for a moment only, which nobody is told to wait for.
// invariant: the engine's own start takes and lends what a person's start does, so no act on another machine waits for
// it.
export function maintenance(context: Context, one: One, now: () => number = () => 0): Context {
    const store = [turn, steps, images].map(exclusive);
    const maintained = withMaintenance(context, (guests, gives) => {
        const name = 'Spwn’s own clean-up';
        if (guests === undefined || guests.length === 0) {
            return one.tried(store, name, now(), () => true)?.release;
        }
        const own = guests.flatMap((id) => [exclusive(guest(id)), exclusive(used(id))]);
        const keys = [...own, shared(images)];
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
