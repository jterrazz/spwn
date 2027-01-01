import type { ComponentProps, ReactElement, ReactNode } from 'react';

import { documents } from '../../../../../composition/documents.ts';
import { DraftWindow } from '../../shell/draft-window.tsx';
import type { Overlays } from '../held.ts';
import { Overlaid, OverlaysGiven } from '../overlaid.tsx';

// value: the overlays a page is drawn under in its own tests: each opening is written down as a line, "spawn on
// value: mac-mini", "upkeep", and nothing is drawn.
function overlaysSeen(seen: string[]): Overlays {
    return {
        machinefile: (machine) => {
            seen.push(`machinefile ${machine}`);
        },
        menu: (target) => {
            seen.push(`menu ${target}`);
        },
        pair: () => {
            seen.push('pair');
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
    return (
        <DraftWindow documents={documents}>
            <OverlaysGiven.Provider value={overlaysSeen(seen)}>{children}</OverlaysGiven.Provider>
        </DraftWindow>
    );
}

// value: the full window with its own local reader whenever a test opens the Machinefiles page.
export function WithEditor(props: ComponentProps<typeof Overlaid>): ReactElement {
    return (
        <DraftWindow documents={documents}>
            <Overlaid {...props} />
        </DraftWindow>
    );
}
