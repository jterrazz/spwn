import { useEffect } from 'react';

import { machineKey } from '../../domain/machines/machines';
import type { Found } from '../../domain/machines/machines';
import { settledRoute } from './route';
import type { Route } from './route';
import type { Router } from './router';

// invariant: a route that named its machine by a text from outside is replaced, once that machine is found, by the
// invariant: route of the machine's own key: from then on the page stays that machine's, whatever is created or
// invariant: listed under the same name later.
function keyed(route: Route, found: Found | undefined): Route {
    if (route.page !== 'machine' || found === undefined) {
        return route;
    }
    const machine = machineKey(found.mac, found.vm?.Name);
    return machine === route.machine ? route : { ...route, machine };
}

export function useSettledRoute({ route, replace }: Router, found: Found | undefined): void {
    const settled = keyed(
        settledRoute(route, found !== undefined && found.vm === undefined),
        found,
    );
    useEffect(() => {
        if (settled !== route) {
            replace(settled);
        }
    }, [replace, route, settled]);
}
