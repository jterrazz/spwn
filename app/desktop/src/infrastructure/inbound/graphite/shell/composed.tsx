import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Ask } from '../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import { useShellView } from './fleet.ts';
import { FleetRead } from './fleeted.tsx';
import type { Fleeted } from './fleeted.tsx';
import type { PageModule, TabModule } from './modules.ts';
import { Shell } from './shell.tsx';

export function Composed({
    ask,
    clock,
    find,
    fleet,
    pages,
    tabs,
}: {
    readonly ask?: Ask;
    readonly clock: () => number;
    readonly find: () => void;
    readonly fleet: Fleet;
    readonly pages: readonly PageModule[];
    readonly tabs: readonly TabModule[];
}): ReactElement {
    const view = useShellView(fleet, clock);
    const read = useMemo<Fleeted>(() => ({ clock, fleet }), [clock, fleet]);
    return (
        <FleetRead.Provider value={read}>
            <Shell
                {...(ask === undefined ? {} : { ask })}
                find={find}
                pages={pages}
                tabs={tabs}
                view={view}
            />
        </FleetRead.Provider>
    );
}
