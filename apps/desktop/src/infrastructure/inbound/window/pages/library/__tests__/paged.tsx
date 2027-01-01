import type { ReactElement, ReactNode } from 'react';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { working } from '../../../../../../application/gateway/work.ts';
import type { Route } from '../../../../../../application/routes/route.ts';
import { NOW } from '../../../overlays/__tests__/world.ts';
import { PageGiven } from '../../../shell/context.tsx';
import type { PageContext } from '../../../shell/context.tsx';

/** A part of a page on a fleet, with what it says aloud kept in `said`. */
export function Paged({
    children,
    fleet,
    opened = [],
    said = [],
}: {
    readonly children: ReactNode;
    readonly fleet: Fleet;
    readonly opened?: Route[];
    readonly said?: string[];
}): ReactElement {
    const given: PageContext = {
        announce: (word) => {
            said.push(word);
        },
        ask: async () => {
            await Promise.resolve();
        },
        begin: working((error) => {
            said.push(String(error));
        }).begin,
        clock: () => NOW,
        filter: () => undefined,
        fleet,
        open: (route) => {
            opened.push(route);
        },
        route: { id: 'web', page: 'machinefile' },
        tabs: [],
    };
    return <PageGiven.Provider value={given}>{children}</PageGiven.Provider>;
}
