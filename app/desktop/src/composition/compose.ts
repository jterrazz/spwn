import type { Ask, Question } from '@spwn/extension';

import type { Engine } from '../application/gateway/engine.ts';
import type { Shell } from '../application/gateway/shell.ts';
import { open } from '../infrastructure/inbound/window/desktop.tsx';
import { said } from '../infrastructure/inbound/window/engine-line.ts';
import { machine } from '../infrastructure/inbound/window/window.ts';
import { replacedEngine } from '../infrastructure/outbound/replaced-engine/engine.ts';
import { questions } from './questions.generated.ts';

/**
 * The desktop app, composed: the system it runs on, the window of one machine, the line of the engine as the window
 * says it, the desktop opened in a page, and the `question` a call that asks says before it runs, as its declaration
 * writes it; none for a call that asks nothing.
 */
export type Desktop = {
    readonly follow: (heard: (sentence: string) => void) => () => void;
    readonly machine: (ask: Ask, name: string) => string;
    readonly open: (page: Document | undefined) => () => void;
    readonly question: (call: string) => Question | undefined;
    readonly system: Shell['system'];
};

/**
 * The one composition of the desktop app: every entry hands it the shell of its system, and nothing else differs.
 * The engine is the one the Mac already runs, unless a proof hands another; it is reached once, when it is first
 * followed, never before, and the shell is told at each sentence that there is something to read.
 */
export function compose(shell: Shell, engine?: Engine): Desktop {
    let reached = engine;
    const reach = (): Engine => {
        reached ??= replacedEngine();
        return reached;
    };
    return {
        follow: (heard) =>
            reach().follow((line) => {
                heard(said(line));
                shell.drawn();
            }),
        machine,
        open: (page) => {
            const root = page?.querySelector<HTMLElement>('#desktop');
            return root ? open(root, reach(), shell) : () => undefined;
        },
        question: (call) => questions[call],
        system: shell.system,
    };
}
