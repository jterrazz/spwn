import type { Ask } from '@spwn/extension';

import type { Shell } from '../application/gateway/shell.ts';
import { machine } from '../infrastructure/inbound/window/window.ts';

/** The desktop app, composed: the system it runs on, and the window of one machine. */
export type Desktop = {
    readonly machine: (ask: Ask, name: string) => string;
    readonly system: Shell['system'];
};

/** The one composition of the desktop app: every entry hands it the shell of its system, and nothing else differs. */
export function compose(shell: Shell): Desktop {
    return { machine, system: shell.system };
}
