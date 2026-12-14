import { createContext, useContext } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';

// value: what a page or a tab reads its fleet through: the gateway the composition was handed, and the clock its
// value: stamps and elapsed times are said on.
export type Fleeted = { readonly clock: () => number; readonly fleet: Fleet };

export const FleetRead = createContext<Fleeted | null>(null);

export function useFleet(): Fleeted {
    const fleeted = useContext(FleetRead);
    if (fleeted === null) {
        throw new Error('a page of the window reads its fleet inside its shell');
    }
    return fleeted;
}
