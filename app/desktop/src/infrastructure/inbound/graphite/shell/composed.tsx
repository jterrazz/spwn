import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Ask } from '../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Shell as AppShell } from '../../../../application/gateway/shell.ts';
import { useShellView } from './fleet.ts';
import { Fleeting } from './fleeted.tsx';
import type { PageModule, TabModule } from './modules.ts';
import { Shell } from './shell.tsx';

export function Composed({
    ask,
    clock,
    find,
    fleet,
    pages,
    shell,
    tabs,
}: {
    readonly ask?: Ask;
    readonly clock: () => number;
    readonly find: () => void;
    readonly fleet: Fleet;
    readonly pages: readonly PageModule[];
    readonly shell?: AppShell;
    readonly tabs: readonly TabModule[];
}): ReactElement {
    const view = useShellView(fleet, clock);
    const fleeted = useMemo(
        () => ({ clock, fleet, ...(shell === undefined ? {} : { shell }) }),
        [clock, fleet, shell],
    );
    return (
        <Fleeting.Provider value={fleeted}>
            <Shell
                {...(ask === undefined ? {} : { ask })}
                find={find}
                pages={pages}
                tabs={tabs}
                view={view}
            />
        </Fleeting.Provider>
    );
}
