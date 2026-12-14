import { createContext, useContext, useEffect, useState } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow, Read } from '../../../../application/fleet/read.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';

// value: what a page reads and asks through: the fleet, the clock it says "N min ago" from, and the shell of the app
// value: when a process holds one.
export type Fleeted = {
    readonly clock: () => number;
    readonly fleet: Fleet;
    readonly shell?: Shell;
};

export const Fleeting = createContext<Fleeted | null>(null);

export function useFleet(): Fleeted {
    const fleeted = useContext(Fleeting);
    if (fleeted === null) {
        throw new Error('a page of the window reads the fleet inside its shell');
    }
    return fleeted;
}

// invariant: a read is `waiting` until its first answer, and a page never draws a stand-in in its place.
export function useRead<T>(follow: Follow<T>): Read<T> {
    const [read, setRead] = useState<Read<T>>({ kind: 'waiting' });
    useEffect(() => follow(setRead), [follow]);
    return read;
}
