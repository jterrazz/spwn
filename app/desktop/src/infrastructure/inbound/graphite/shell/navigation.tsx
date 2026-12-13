import { createContext, useContext } from 'react';

import type { Route } from '../../../../application/routes/route.ts';
import type { TabModule } from './modules.ts';

export type Navigation = {
    readonly filter: (route: Route) => void;
    readonly open: (route: Route) => void;
    readonly route: Route;
    readonly tabs: readonly TabModule[];
};

export const Navigated = createContext<Navigation | null>(null);

export function useNavigation(): Navigation {
    const navigation = useContext(Navigated);
    if (navigation === null) {
        throw new Error('a page of the window is drawn inside its shell');
    }
    return navigation;
}

export type Announce = (said: string) => void;

export const Announced = createContext<Announce>(() => undefined);

export function useAnnounce(): Announce {
    return useContext(Announced);
}
