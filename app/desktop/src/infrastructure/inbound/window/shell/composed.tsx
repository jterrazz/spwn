import type { ReactElement } from 'react';

import type { Ask } from '../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Shell as App } from '../../../../application/gateway/shell.ts';
import type { Work } from '../../../../application/gateway/work.ts';
import { useShellView } from './fleet.ts';
import type { PageModule, TabModule } from './modules.ts';
import { Shell } from './shell.tsx';
import type { Voice } from './voice.ts';

export function Composed({
    ask,
    clock,
    creating,
    find,
    fleet,
    moved,
    pages,
    shell,
    tabs,
    voice,
    work,
}: {
    readonly ask?: Ask;
    readonly clock: () => number;
    readonly creating?: Readonly<Record<string, string>>;
    readonly find: () => void;
    readonly fleet: Fleet;
    readonly moved?: (at: string) => void;
    readonly pages: readonly PageModule[];
    readonly shell?: App;
    readonly tabs: readonly TabModule[];
    readonly voice?: Voice;
    readonly work?: Work;
}): ReactElement {
    const view = useShellView(fleet, clock);
    return (
        <Shell
            {...(ask === undefined ? {} : { ask })}
            clock={clock}
            find={find}
            fleet={fleet}
            {...(moved === undefined ? {} : { moved })}
            pages={pages}
            {...(shell === undefined ? {} : { shell })}
            tabs={tabs}
            view={creating === undefined ? view : { ...view, creating }}
            {...(voice === undefined ? {} : { voice })}
            {...(work === undefined ? {} : { work })}
        />
    );
}
