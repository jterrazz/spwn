import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Ask } from '../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Shell as AppShell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import type { Work } from '../../../../application/gateway/work.ts';
import { useShellView } from './fleet.ts';
import { FleetOf } from './fleeted.tsx';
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
    work,
}: {
    readonly ask?: Ask;
    readonly clock: () => number;
    readonly find: () => void;
    readonly fleet: Fleet;
    readonly pages: readonly PageModule[];
    readonly shell?: AppShell;
    readonly tabs: readonly TabModule[];
    readonly work?: Work;
}): ReactElement {
    const view = useShellView(fleet, clock);
    // invariant: work begun where no code awaits it is kept by the composition's, or by one whose failure is reported to the window.
    const held = useMemo(() => work ?? working(reportError), [work]);
    const fleeted = useMemo(
        () => ({ begin: held.begin, clock, fleet, ...(shell === undefined ? {} : { shell }) }),
        [held, clock, fleet, shell],
    );
    return (
        <FleetOf.Provider value={fleeted}>
            <Shell
                {...(ask === undefined ? {} : { ask })}
                find={find}
                pages={pages}
                tabs={tabs}
                view={view}
            />
        </FleetOf.Provider>
    );
}
