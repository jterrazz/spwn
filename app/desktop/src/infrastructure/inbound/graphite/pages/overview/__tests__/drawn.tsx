import type { ReactElement } from 'react';

import type { Act, Ask } from '../../../../../../application/fleet/acts.ts';
import type { Answer } from '../../../../../../application/fleet/gateway.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import { FIXED_NOW } from '../../../../../outbound/fixture/state.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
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

// value: the window at an address on the fixture's fleet, its acts' steps run at once, on the proof's fixed clock.
export function windowAt(hash: string, variant: Variant = 'drawn', ask?: Ask): ReactElement {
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
        variant,
    });
    return (
        <Composed
            {...(ask === undefined ? {} : { ask })}
            clock={() => FIXED_NOW}
            find={() => undefined}
            fleet={fleet}
            pages={[module]}
            tabs={[]}
        />
    );
}
