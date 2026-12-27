import type { ReactElement } from 'react';

import type { Act, Ask } from '../../../../../../application/fleet/acts.ts';
import type { Answer, Fleet } from '../../../../../../application/fleet/gateway.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import { FIXED_NOW } from '../../../../../outbound/fixture/state.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';

// value: what an ask heard, and the answer it gives every act: yes, or nothing for a cancel.
export function asking(answer: Answer | undefined): {
    readonly ask: Ask;
    readonly asked: Act[];
} {
    const asked: Act[] = [];
    return {
        ask: async (act) => {
            asked.push(act);
            await Promise.resolve();
            return answer;
        },
        asked,
    };
}

// value: the words of the window as one line: every break and narrow space one space, a link's colon kept to its name.
export function flat(text: string): string {
    return text.replaceAll(/\s+/gu, ' ').replaceAll(' :', ':');
}

// value: the window at an address on the fixture's fleet, its acts' steps run at once, on the proof's fixed clock; what
// value: it opens of the overlays is written in `seen`.
export function windowAt(
    hash: string,
    variant: 'pending' | Variant = 'drawn',
    ask?: Ask,
    seen: string[] = [],
): ReactElement {
    globalThis.history.replaceState(null, '', hash);
    const fleet = fixtureFleet({
        timer: {
            after: (_ms, then) => {
                const waiting = globalThis.setTimeout(then, 0);
                return () => {
                    globalThis.clearTimeout(waiting);
                };
            },
            now: () => new Date(FIXED_NOW),
        },
        variant: variant === 'pending' ? 'real' : variant,
    });
    return (
        <Overlaying seen={seen}>
            <Composed
                {...(ask === undefined ? {} : { ask })}
                clock={() => FIXED_NOW}
                find={() => undefined}
                fleet={
                    variant === 'pending'
                        ? {
                              ...fleet,
                              devices: (receive) => {
                                  receive({ kind: 'waiting' });
                                  return () => undefined;
                              },
                          }
                        : fleet
                }
                pages={[module]}
                tabs={[]}
            />
        </Overlaying>
    );
}

// value: the window at its Command post on the demo's fleet, some of its reads answered as a proof gives them.
export function postGiven(given: Partial<Fleet>): ReactElement {
    globalThis.history.replaceState(null, '', '#/overview');
    const fleet = fixtureFleet({
        timer: { after: () => () => undefined, now: () => new Date(FIXED_NOW) },
    });
    return (
        <Overlaying>
            <Composed
                clock={() => FIXED_NOW}
                find={() => undefined}
                fleet={{ ...fleet, ...given }}
                pages={[module]}
                tabs={[]}
            />
        </Overlaying>
    );
}
