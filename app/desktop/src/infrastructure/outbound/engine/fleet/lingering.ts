import type { Link } from '../watched.ts';
import { actsOf } from '../watched.ts';
import type { Acts } from '../watched.ts';

// value: how long after a sign-in was left its accounts are read again, and for how long each return to the window
// value: reads them.
const SOON = 30_000;
const WHILE = 600_000;

// invariant: a sign-in that was left can still end on its machine, where nobody tells this window: what shows the
// invariant: accounts reads them again after a little while, and at each return to the window until it is too late.
export function lingering({ timer, visibility }: Link): {
    readonly acts: Acts;
    readonly away: () => void;
} {
    const acts = actsOf();
    let stop: (() => void) | undefined;
    function away(): void {
        stop?.();
        const soon = timer.after(SOON, acts.answered);
        const off = visibility?.listen((visible) => {
            if (visible) {
                acts.answered();
            }
        });
        const over = timer.after(WHILE, () => {
            stop?.();
        });
        stop = () => {
            soon();
            off?.();
            over();
            stop = undefined;
        };
    }
    return { acts, away };
}
