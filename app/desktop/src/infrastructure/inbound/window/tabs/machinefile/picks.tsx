import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { Chosen } from './picked.ts';

// value: the Apply or Keep chosen for each program that differs, by machine (C7 C). The machine page holds them, so
// value: that its header's "Apply N changes…" counts what the Machinefile tab chose, and they outlive a change of tab.
export type Picks = {
    readonly chosen: (machine: string) => Chosen;
    readonly pick: (machine: string, name: string, apply: boolean) => void;
};

const NONE: Chosen = {};

function usePicked(): Picks {
    const [all, setAll] = useState<Readonly<Record<string, Chosen>>>({});
    const pick = useCallback((machine: string, name: string, apply: boolean): void => {
        setAll((before) => ({ ...before, [machine]: { ...before[machine], [name]: apply } }));
    }, []);
    return useMemo(
        () => ({ chosen: (machine: string) => all[machine] ?? NONE, pick }),
        [all, pick],
    );
}

const Picked = createContext<null | Picks>(null);

/** Holds the picks of every machine for what it draws: the machine page, around its header and its tabs. */
export function Picking({ children }: { readonly children: ReactNode }): ReactElement {
    return <Picked.Provider value={usePicked()}>{children}</Picked.Provider>;
}

// invariant: drawn outside a machine page, the tab keeps its picks itself.
export function usePicks(): Picks {
    const own = usePicked();
    return useContext(Picked) ?? own;
}
