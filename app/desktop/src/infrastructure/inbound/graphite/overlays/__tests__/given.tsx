import type { ReactElement, ReactNode } from 'react';

import type { Overlays } from '../held.ts';
import { OverlaysGiven } from '../overlaid.tsx';

// value: the overlays a page is drawn under in its own tests: each opening is written down as a line, "spawn on
// value: mac-mini", "upkeep", and nothing is drawn.
export function overlaysSeen(seen: string[]): Overlays {
    return {
        machinefile: (machine) => {
            seen.push(`machinefile ${machine}`);
        },
        menu: (target) => {
            seen.push(`menu ${target}`);
        },
        pair: (code) => {
            seen.push(code === undefined ? 'pair' : `pair ${code}`);
        },
        palette: () => {
            seen.push('palette');
        },
        spawn: (from) => {
            const named = from?.machinefile === undefined ? '' : ` ${from.machinefile}`;
            const on = from?.on === undefined ? '' : ` on ${from.on}`;
            seen.push(`spawn${named}${on}`);
        },
        toast: (said) => {
            seen.push(`toast ${said}`);
        },
        upkeep: () => {
            seen.push('upkeep');
        },
    };
}

export function Overlaying({
    children,
    seen = [],
}: {
    readonly children: ReactNode;
    readonly seen?: string[];
}): ReactElement {
    return <OverlaysGiven.Provider value={overlaysSeen(seen)}>{children}</OverlaysGiven.Provider>;
}
