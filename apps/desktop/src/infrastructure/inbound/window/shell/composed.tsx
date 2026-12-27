import { memo } from 'react';
import type { ReactElement } from 'react';

import type { Ask, Opens } from '../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Shell as App } from '../../../../application/gateway/shell.ts';
import type { Work } from '../../../../application/gateway/work.ts';
import { useShellView } from './fleet.ts';
import type { PageModule, TabModule } from './modules.ts';
import { Shell } from './shell.tsx';
import { madeIn } from './view.ts';
import type { Making } from './view.ts';
import type { Voice } from './voice.ts';

function Frame({
    ask,
    clock,
    find,
    fleet,
    making,
    moved,
    opens,
    pages,
    shell,
    tabs,
    voice,
    work,
}: {
    readonly ask?: Ask;
    readonly clock: () => number;
    readonly find: () => void;
    readonly fleet: Fleet;
    readonly making?: Making;
    readonly moved?: (at: string) => void;
    readonly opens?: Opens;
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
            {...(opens === undefined ? {} : { opens })}
            pages={pages}
            {...(shell === undefined ? {} : { shell })}
            tabs={tabs}
            view={madeIn(view, making)}
            {...(voice === undefined ? {} : { voice })}
            {...(work === undefined ? {} : { work })}
        />
    );
}

// invariant: an overlay alone leaves the frame underneath it unchanged. The frame still follows its own fleet reads.
export const Composed = memo(Frame);
