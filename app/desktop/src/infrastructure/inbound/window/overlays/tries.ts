import { useMemo, useState } from 'react';

import type { Fleet, Ran } from '../../../../application/fleet/gateway.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import type { Tried, Tries } from '../parts/tries.ts';

const afterOf = (ran: Ran, now: number): Tried =>
    ran.kind === 'done'
        ? { trying: false }
        : {
              failed: now,
              trying: false,
              ...(ran.unanswered === true ? { unanswered: true as const } : {}),
          };

// invariant: a try is said from its press to its answer, and one with no answer is dated by the window's clock. A
// invariant: try asked over again leaves what it says to the one that took its place.
export function useTries(source: Fleet, clock: () => number): readonly [Fleet, Tries] {
    const [tries, setTries] = useState<Tries>({});
    const fleet = useMemo<Fleet>(
        () => ({
            ...source,
            run: async (call, answer, attempt, progress): Promise<Ran> => {
                const running = async () => await source.run(call, answer, attempt, progress);
                if (call.name !== 'devices.reach') {
                    return await running();
                }
                const id = call.windowDevice ?? text(call, 'device');
                const mark = (tried: Tried): void => {
                    if (attempt?.signal.aborted !== true) {
                        setTries((was) => ({ ...was, [id]: tried }));
                    }
                };
                mark({ trying: true });
                let after: Tried | undefined;
                try {
                    const ran = await running();
                    after = afterOf(ran, clock());
                    return ran;
                } finally {
                    mark(after ?? { failed: clock(), trying: false });
                }
            },
        }),
        [clock, source],
    );
    return [fleet, tries];
}
