import { useCallback } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { usePage } from '../../shell/context.tsx';

// invariant: every act of the Library but a change of a file, whose plan stands on its own page, is confirmed through the Ask port first, its command line formed by
// commandOf alone, and it runs only on the answer the owner gave; what it became is said in the live region.
export function useAct(view: () => View): (call: Call) => Promise<void> {
    const { announce, ask, fleet } = usePage();
    return useCallback(
        async (call: Call): Promise<void> => {
            const act = actOf(call, view(), fleet.built);
            const answer = await ask(act);
            if (answer === undefined) {
                return;
            }
            const ran = await fleet.run(act.call, answer);
            announce(ran.said);
        },
        [ask, announce, fleet, view],
    );
}
