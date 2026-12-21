import { createContext, useContext, useEffect, useState } from 'react';

import type { Ask } from '../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import type { Route } from '../../../../application/routes/route.ts';
import type { TabModule } from './modules.ts';

export type Delay = { readonly read: Pending; readonly last: number | undefined };
export type Delayed = (delay: Delay) => () => void;

export type Announce = (said: string) => void;

// value: all a page and a tab are given by the shell, and nothing else: the fleet gateway the window is composed on,
// value: the clock it says time by, the route it shows and how it opens or filters another, the tabs a machine may
// value: have, the live region it says a finished act in, the Ask port every act goes through, the work it begins
// value: where no code awaits a press, and the shell of the app when a process holds one.
export type PageContext = {
    readonly announce: Announce;
    readonly ask: Ask;
    readonly begin: Begin;
    readonly clock: () => number;
    readonly delayed?: Delayed;
    readonly filter: (route: Route) => void;
    readonly fleet: Fleet;
    readonly open: (route: Route) => void;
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

// invariant: one subscription keeps one date. When a figure disappears its retry belongs to
// invariant: the current page only until another answer, a new attempt or disposal.
export function listening<T>(
    follow: Follow<T>,
    heard: (read: Read<T>, last: number | undefined) => void,
    delayed?: Delayed,
): () => void {
    let last: number | undefined;
    let clear: (() => void) | undefined;
    const stop = follow((read) => {
        clear?.();
        clear = undefined;
        if (read.kind === 'read') {
            last = read.at;
        }
        const pending = read.kind === 'read' ? read.refresh : read;
        if (pending?.retry !== undefined) {
            clear = delayed?.({ read: pending, last });
        }
        heard(read, last);
    });
    return () => {
        clear?.();
        stop();
    };
}

type Reading<T> = { readonly read: Read<T>; readonly last: number | undefined };

export function useReading<T>(follow: Follow<T>, delayed?: Delayed): Reading<T> {
    const [state, setState] = useState<Reading<T> & { follow: Follow<T> }>();
    useEffect(
        () =>
            listening(
                follow,
                (read, last) => {
                    setState({ follow, read, last });
                },
                delayed,
            ),
        [follow, delayed],
    );
    return state?.follow === follow ? state : { read: { kind: 'waiting' }, last: undefined };
}

export function useRead<T>(follow: Follow<T>): Read<T> {
    return useReading(follow, useContext(PageGiven)?.delayed).read;
}
