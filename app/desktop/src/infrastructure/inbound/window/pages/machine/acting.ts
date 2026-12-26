import { useCallback, useMemo } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Act } from '../../../../../application/fleet/acts.ts';
import { failedOf } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { onceRead, passed, useRefused } from '../../parts/refused.tsx';
import type { Refused } from '../../parts/refused.tsx';
import { usePage } from '../../shell/context.tsx';

export function valueOf<T>(read: Read<T>): T | undefined {
    return read.kind === 'read' ? read.value : undefined;
}

// value: how a page acts: what an act says from its call, whether the source carries it, and running it.
export type Acting = {
    readonly closed: (call: Call) => boolean;
    readonly run: (call: Call) => void;
};

// invariant: every act is said from its call and asked first, but one that changes nothing; only what the owner confirmed runs, and what
// it became is said in the live region, a refusal in place. The act is begun with the page context's `begin`, so the composition keeps
// it and says a failure. A call the source does not carry draws its button closed.
export function useActing(
    view: View,
    place: string,
): { readonly acting: Acting; readonly refused: Refused | undefined } {
    const { announce, ask, begin, fleet } = usePage();
    const { refuse, refused } = useRefused(place);
    const said = useCallback((call: Call): Act => actOf(call, view, fleet.built), [view, fleet]);
    const run = useCallback(
        function run(call: Call): void {
            const again: () => void = onceRead(
                { begin, fleet },
                () => {
                    run(call);
                },
                (why) => {
                    refuse(why, again);
                },
            );
            refuse();
            begin(async () => {
                const act = said(call);
                const answer = await ask(act);
                if (answer === undefined) {
                    return;
                }
                const ran = await fleet.run(act.call, answer);
                if (failedOf(ran)) {
                    // invariant: a refusal with a way out is the notice that holds its button, and is said there alone.
                    refuse(
                        ran.offer === undefined ? ran.said : undefined,
                        ran.old === true ? again : undefined,
                        ran.unanswered,
                    );
                } else {
                    passed(ran, { announce, refuse });
                }
            });
        },
        [ask, said, fleet, announce, begin, refuse],
    );
    const acting = useMemo<Acting>(
        () => ({ closed: (call) => 'waits' in said(call).command, run }),
        [said, run],
    );
    return { acting, refused };
}
