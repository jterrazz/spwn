import type { Ask } from '../../../../application/fleet/acts.ts';
import type { Answer } from '../../../../application/fleet/gateway.ts';
import type { Announce } from './context.tsx';

// invariant: nothing runs unconfirmed (ADR-023): until the confirmation sheet exists, an act is said in the live region
// and answered as cancelled.
export function announcing(announce: Announce): Ask {
    return async (act): Promise<Answer | undefined> => {
        announce(`${act.title} The confirmation is not built yet.`);
        await Promise.resolve();
        return;
    };
}
