import { createContext, useContext, useEffect, useState } from 'react';

import type { Ask, Opens } from '../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow, Read } from '../../../../application/fleet/read.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import type { Route } from '../../../../application/routes/route.ts';
import type { TabModule } from './modules.ts';

export type Announce = (said: string) => void;

// value: all a page and a tab are given by the shell, and nothing else: the fleet gateway the window is composed on,
// value: the clock it says time by, the route it shows and how it opens or filters another, the tabs a machine may
// value: have, the live region it says a finished act in, the Ask port every act goes through and the question opened while
// value: what it asks is read, the work it begins
// value: where no code awaits a press, and the shell of the app when a process holds one.
export type PageContext = {
    readonly announce: Announce;
    readonly ask: Ask;
    readonly begin: Begin;
    readonly clock: () => number;
    readonly filter: (route: Route) => void;
    readonly fleet: Fleet;
    readonly open: (route: Route) => void;
    readonly opens?: Opens;
    readonly route: Route;
    readonly shell?: Shell;
    readonly tabs: readonly TabModule[];
};

export const PageGiven = createContext<null | PageContext>(null);

// invariant: the one way a page or a tab reads what the shell gives it: what a page needs of the shell is a field of
// `PageContext`, never a context of the page's own.
export function usePage(): PageContext {
    const given = useContext(PageGiven);
    if (given === null) {
        throw new Error('a page of the window is drawn inside its shell');
    }
    return given;
}

// value: how what is drawn beside the pages begins its work: a sheet, or the result of an act.
export const Beginning = createContext<Begin | null>(null);

// invariant: a part drawn in a page and beside one alike begins its work with whichever holds it.
export function useBegin(): Begin {
    const page = useContext(PageGiven);
    const begin = useContext(Beginning) ?? page?.begin;
    if (begin === undefined) {
        throw new Error('a part of the window begins its work inside the window');
    }
    return begin;
}

export function useRead<T>(follow: Follow<T>, asked = 0): Read<T> {
    const [state, setState] = useState<{ follow: Follow<T>; read: Read<T> }>();
    useEffect(
        () =>
            follow((read) => {
                setState({ follow, read });
            }, asked > 0),
        [follow, asked],
    );
    return state?.follow === follow ? state.read : { kind: 'waiting' };
}
