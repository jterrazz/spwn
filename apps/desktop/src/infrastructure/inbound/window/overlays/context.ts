import { createContext, useContext } from 'react';

import type { Overlays } from './held.ts';

export const OverlaysGiven = createContext<null | Overlays>(null);

// invariant: a page or a tab opens an overlay only through the overlays the window holds, never outside them.
export function useOverlays(): Overlays {
    const overlays = useContext(OverlaysGiven);
    if (overlays === null) {
        throw new Error('an overlay of the window is opened inside its overlays');
    }
    return overlays;
}
