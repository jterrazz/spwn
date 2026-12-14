import { createContext, useContext } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';

// value: what a page reads its data through: the fleet gateway its composition was given, and the clock it draws
// value: every "ago" on.
export type Sourced = { readonly clock: () => number; readonly fleet: Fleet };

export const Fleeted = createContext<null | Sourced>(null);

export function useFleet(): Sourced {
    const sourced = useContext(Fleeted);
    if (sourced === null) {
        throw new Error('a page of the window reads the fleet inside its composition');
    }
    return sourced;
}
