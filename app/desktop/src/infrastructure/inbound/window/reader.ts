import type { Asked, PageRead } from '@spwn/core/extension/display';

import type { Engine } from '../../../application/gateway/engine.ts';
import { beneath, over } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { placeholder } from './drafted.ts';

/** The open page as held until the engine answers for it. */
export const UNREAD: PageRead = { state: 'loading' };

/** What reads one page at a time: it turns to a page and gives what was answered at once, or stops reading. */
export type Reader = {
    readonly close: () => void;
    readonly turn: (page: string, asked: Asked) => PageRead;
};

const still = (): void => undefined;

// invariant: one page is read at a time. Turning to a page stops the reading of the one before, and gives what
// invariant: the engine answers at once; every later answer is `heard`, under the name of its page. A page of a
// invariant: space left for later is the window's own, and the engine is not asked for it. Answers are held in the
// invariant: order the readings were asked: an answer of a reading turned from or closed, the same page asked again
// invariant: included, is dropped, so an older answer that arrives late never paints over a newer one (LAT-2).
/** The reader of one engine, which tells `heard` each later answer under the name of its page. */
export function reader(engine: Engine, heard: (page: string, read: PageRead) => void): Reader {
    let leave = still;
    let turns = 0;
    return {
        close: () => {
            turns += 1;
            leave();
        },
        turn: (page, asked) => {
            leave();
            leave = still;
            turns += 1;
            const turn = turns;
            const own = placeholder(page);
            if (own !== undefined) {
                return own;
            }
            let first = UNREAD;
            let turned = false;
            leave = engine.read(page, asked, (read) => {
                if (turn !== turns) {
                    return;
                }
                if (turned) {
                    heard(page, read);
                } else {
                    first = read;
                }
            });
            turned = true;
            return first;
        },
    };
}

// invariant: a page drawn over another leaves that one drawn behind it, read as any open page is; any other page
// invariant: has none beneath it, and the reading of the one there was stops.
/** The page beneath the open one, read by `below`, when the open page is drawn over another. */
export function under(state: Navigated, below: Reader): PageRead | undefined {
    if (over(state.page)) {
        return below.turn(beneath(state), {});
    }
    below.close();
    return undefined;
}
