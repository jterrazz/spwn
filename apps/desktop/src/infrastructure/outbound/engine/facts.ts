import type { Follow, Read } from '../../../application/fleet/read.ts';
import { doubt, factOf, isLeft } from './fact.ts';
import type { Fact, Wanted } from './fact.ts';
import { heardAt } from './fleet/asked.ts';
import { pictured, renewing } from './picture.ts';
import { anew, begin, open, rewatch, shownOf, sightOf, start } from './sight.ts';
import type { Sight } from './sight.ts';
import { whileVisible } from './visible.ts';
import type { Link } from './watched.ts';

// value: what the first reader of a fact and the last one change of the watch.
function watchedBy(on: Sight) {
    let close: (() => void) | undefined;
    return {
        came: (fact: Fact): void => {
            fact.now = { kind: 'waiting' };
            fact.settled = false;
            if (close === undefined) {
                close = whileVisible(on.link.visibility, () => start(on));
            } else if (on.wait !== undefined) {
                open(on);
            } else if (on.opened) {
                begin(on, fact);
                rewatch(on);
            }
            if (!on.opened) {
                doubt(fact, { kind: 'waiting' });
            }
        },
        left: (key: string, fact: Fact): void => {
            fact.ask();
            // invariant: a page that asks again leaves its fact and takes it back in one turn, and finds what it held.
            queueMicrotask(() => {
                if (fact.wanted.loose === true && fact.readers.size === 0) {
                    on.facts.delete(key);
                }
            });
            if (shownOf(on).length === 0) {
                close?.();
                close = undefined;
            } else {
                rewatch(on);
            }
        },
    };
}

/**
 * The facts of one window: each is asked for once by its ordinary call, which every wait and notice of the window
 * speaks of, and one watch tells each change of them all from then on, by its revision.
 */
// invariant: only what is on screen is watched, and nothing at all while nobody looks. What was held stays held, so what
// invariant: is shown again draws at once and asks only what changed.
export function factsOf(link: Link): (wanted: Wanted) => Follow<unknown> {
    const on = sightOf(link);
    const { facts } = on;
    const { came, left } = watchedBy(on);
    return (wanted) => (hears, again) => {
        const key = JSON.stringify([wanted.call, wanted.input]);
        const fact =
            facts.get(key) ??
            factOf(
                wanted,
                pictured(link.picture, wanted.call, heardAt(link)),
                renewing(link.picture, wanted.call),
            );
        facts.set(key, fact);
        const reader = (read: Read<unknown>): void => {
            hears(read);
        };
        fact.readers.add(reader);
        const loud = wanted.quiet === true ? 0 : 1;
        fact.loud += loud;
        const isFirst = fact.readers.size === 1;
        if (isFirst) {
            came(fact);
        }
        if (again === true && on.opened && (!isFirst || isLeft(fact))) {
            anew(on, fact);
        } else if (!isFirst) {
            hears(fact.now);
        }
        return () => {
            if (!fact.readers.delete(reader)) {
                return;
            }
            fact.loud -= loud;
            if (fact.readers.size === 0) {
                left(key, fact);
            }
        };
    };
}
