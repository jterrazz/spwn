import { createContext, useContext, useEffect, useState } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow, Read } from '../../../../application/fleet/read.ts';

// value: what a page reads the fleet through: the gateway the window is composed on, and the clock its stamps use.
export type Fleeted = { readonly clock: () => number; readonly fleet: Fleet };

export const FleetOf = createContext<Fleeted | null>(null);

export function useFleet(): Fleeted {
    const fleeted = useContext(FleetOf);
    if (fleeted === null) {
        throw new Error('a page of the window reads the fleet inside its shell');
    }
    return fleeted;
}

// value: one read of the fleet followed while the page shows: `waiting` until its first answer.
export function useRead<T>(follow: Follow<T>): Read<T> {
    const [read, setRead] = useState<Read<T>>({ kind: 'waiting' });
    useEffect(() => follow(setRead), [follow]);
    return read;
}
