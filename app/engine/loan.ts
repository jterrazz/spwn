import type { Key } from './keys.ts';
import type { Lend } from './lent.ts';

// value: the keys a call took: what lends some of them, and what lets go of them.
export type Taken = { readonly lend: Lend; readonly release: () => void };

// value: what a call that holds its keys lends them by, and what lets go of those it holds then: `free` gives keys back,
// `again` takes them again, within the wait of the call where it is told `bounded`.
export function lentOf(
    keys: readonly Key[],
    free: (away: readonly Key[]) => void,
    again: (away: readonly Key[], bounded: boolean) => Promise<void>,
): Taken {
    let held = keys;
    let isOver = false;
    return {
        // invariant: only the keys lent are let go, so no other call begins what this one is in the middle of. They are
        // taken again before any call that waits, since such a call may wait for the keys kept. A call that ended lends
        // nothing and takes nothing again, whatever part of it still runs.
        lend: async (lent, part, bounded = false) => {
            if (isOver) {
                return await part();
            }
            const away = held.filter((key) => lent.some((one) => one.name === key.name));
            held = held.filter((key) => !away.includes(key));
            free(away);
            const ended = await part();
            if (isOver) {
                return ended;
            }
            await again(away, bounded);
            if (isOver) {
                free(away);
            } else {
                held = [...held, ...away];
            }
            return ended;
        },
        release: () => {
            isOver = true;
            free(held);
        },
    };
}
