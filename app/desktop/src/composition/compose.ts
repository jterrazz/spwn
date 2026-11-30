import type { Ask, Question } from '@spwn/extension';

import type { Shell } from '../application/gateway/shell.ts';
import { machine } from '../infrastructure/inbound/window/window.ts';
import { questions } from './questions.generated.ts';

/**
 * The desktop app, composed: the system it runs on, the window of one machine, and the `question` a call that asks
 * says before it runs, as its declaration writes it; none for a call that asks nothing.
 */
export type Desktop = {
    readonly machine: (ask: Ask, name: string) => string;
    readonly question: (call: string) => Question | undefined;
    readonly system: Shell['system'];
};

/** The one composition of the desktop app: every entry hands it the shell of its system, and nothing else differs. */
export function compose(shell: Shell): Desktop {
    return { machine, question: (call) => questions[call], system: shell.system };
}
