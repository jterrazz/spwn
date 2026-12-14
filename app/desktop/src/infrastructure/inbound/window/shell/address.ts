import { useCallback, useEffect, useRef, useState } from 'react';

import { address, parsed } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { arrived, filtered, opened } from '../../../../application/routes/trail.ts';
import type { Trail } from '../../../../application/routes/trail.ts';

export type Moved = 'arrived' | 'filtered' | 'opened';

export type Addressed = {
    readonly back: () => void;
    readonly filter: (route: Route) => void;
    readonly forward: () => void;
    readonly moved: Moved;
    readonly open: (route: Route) => void;
    readonly route: Route;
    readonly trail: Trail;
};

type Where = { readonly moved: Moved; readonly route: Route; readonly trail: Trail };

function landed(): Route {
    const read = parsed(globalThis.location.hash);
    if (read.moved) {
        globalThis.history.replaceState(null, '', address(read.route));
    }
    return read.route;
}

function started(): Where {
    const route = landed();
    return { moved: 'opened', route, trail: { ahead: [], at: address(route), behind: [] } };
}

export function useAddress(): Addressed {
    const [where, setWhere] = useState<Where>(started);
    const latest = useRef(where);
    latest.current = where;

    useEffect(() => {
        const moved = (): void => {
            const route = landed();
            setWhere((before) => {
                const trail = arrived(before.trail, address(route));
                return trail === before.trail ? before : { moved: 'arrived', route, trail };
            });
        };
        globalThis.addEventListener('popstate', moved);
        globalThis.addEventListener('hashchange', moved);
        return () => {
            globalThis.removeEventListener('popstate', moved);
            globalThis.removeEventListener('hashchange', moved);
        };
    }, []);

    const open = useCallback((route: Route): void => {
        const to = address(route);
        const trail = opened(latest.current.trail, to);
        if (trail !== latest.current.trail) {
            globalThis.history.pushState(null, '', to);
        }
        setWhere({ moved: 'opened', route, trail });
    }, []);

    const filter = useCallback((route: Route): void => {
        const to = address(route);
        globalThis.history.replaceState(null, '', to);
        setWhere({ moved: 'filtered', route, trail: filtered(latest.current.trail, to) });
    }, []);

    const back = useCallback((): void => {
        if (where.trail.behind.length > 0) {
            globalThis.history.back();
        }
    }, [where.trail.behind.length]);

    const forward = useCallback((): void => {
        if (where.trail.ahead.length > 0) {
            globalThis.history.forward();
        }
    }, [where.trail.ahead.length]);

    return {
        back,
        filter,
        forward,
        moved: where.moved,
        open,
        route: where.route,
        trail: where.trail,
    };
}

// invariant: whoever holds the window is told each address it moves to, once the move is drawn, whether a press, a
// invariant: filter, Back or Forward moved it.
export function useToldAt(at: Addressed, told: ((hash: string) => void) | undefined): void {
    const { route } = at;
    useEffect(() => {
        told?.(globalThis.location.hash);
    }, [route, told]);
}
