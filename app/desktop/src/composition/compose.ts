import type { Ask } from '@spwn/extension';

import type { Engine } from '../application/gateway/engine.ts';
import type { Shell } from '../application/gateway/shell.ts';
import { open } from '../infrastructure/inbound/window/engine-line.ts';
import { machine } from '../infrastructure/inbound/window/window.ts';
import { replacedEngine } from '../infrastructure/outbound/replaced-engine/engine.ts';

/** The desktop app, composed: the system it runs on, the window of one machine, and the window opened in a page. */
export type Desktop = {
    readonly machine: (ask: Ask, name: string) => string;
    readonly open: (page: Document | undefined) => () => void;
    readonly system: Shell['system'];
};

/**
 * The one composition of the desktop app: every entry hands it the shell of its system, and nothing else differs.
 * The engine is the one the Mac already runs, unless a proof hands another; it is reached when the window opens,
 * never before.
 */
export function compose(shell: Shell, engine?: Engine): Desktop {
    return {
        machine,
        open: (page) => {
            const root = page?.querySelector<HTMLElement>('#desktop');
            return root ? open(root, engine ?? replacedEngine(), shell.drawn) : () => undefined;
        },
        system: shell.system,
    };
}
