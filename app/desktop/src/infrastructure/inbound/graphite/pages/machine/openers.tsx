import { createContext, useContext, useMemo } from 'react';

import { useAnnounce } from '../../shell/navigation.tsx';

// value: the overlays a machine's header opens, which the overlays provide: its ⋯ menu from the button that opened
// value: it, the spawn sheet on a device, and a terminal on the place.
export type Openers = {
    readonly menu: (place: string, from: HTMLElement) => void;
    readonly spawn: (device: string) => void;
    readonly terminal: (place: string) => void;
};

export const Opening = createContext<null | Openers>(null);

// invariant: until the overlays provide their openers, each says in the live region that it is not built yet and
// opens nothing.
export function useOpeners(): Openers {
    const provided = useContext(Opening);
    const announce = useAnnounce();
    return useMemo(
        () =>
            provided ?? {
                menu: () => {
                    announce('The menu is not built yet.');
                },
                spawn: () => {
                    announce('The spawn sheet is not built yet.');
                },
                terminal: () => {
                    announce('Open terminal is not built yet.');
                },
            },
        [provided, announce],
    );
}
