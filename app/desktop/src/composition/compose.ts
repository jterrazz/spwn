import type { Ask, Question } from '@spwn/core/extension/display';

import type { Engine } from '../application/gateway/engine.ts';
import { named, product } from '../application/gateway/shell.ts';
import type { Shell } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';
import { open } from '../infrastructure/inbound/window/desktop.tsx';
import { said } from '../infrastructure/inbound/window/engine-line.ts';
import { machine } from '../infrastructure/inbound/window/window.ts';
import { nextEngine } from '../infrastructure/outbound/engine/engine.ts';
import { tauriTransport, windowTimer } from '../infrastructure/outbound/engine/tauri.ts';
import { questions } from './questions.generated.ts';

/**
 * The desktop app, composed: the system it runs on, the window of one machine, the line of the engine as the window
 * says it, and the desktop opened in a page, where a call that asks says the question its declaration writes.
 */
export type Desktop = {
    readonly follow: (heard: (sentence: string) => void) => () => void;
    readonly machine: (ask: Ask, name: string) => string;
    readonly open: (page: Document | undefined) => () => void;
    readonly system: Shell['system'];
};

/**
 * The question each call that asks says before it runs, as its declaration writes it, in the name of the `app` the
 * window is drawn in (plan amendment 191); none for a call that asks none.
 */
export function questionsOf(app: string): (call: string) => Question | undefined {
    return (call) => {
        const question = questions[call];
        return question === undefined
            ? undefined
            : {
                  detail: named(question.detail, app),
                  loses: named(question.loses, app),
                  title: named(question.title, app),
              };
    };
}

/** A work that failed is reported to the webview, as an error no code caught, in the one log the desktop has. */
export function failed(error: unknown): void {
    globalThis.reportError(error);
}

/**
 * The one composition of the desktop app: every entry hands it the shell of its system, and nothing else differs.
 * The engine is the one of this tree, unless a proof hands another; it is reached once, when it is first
 * followed, never before, and the shell is told at each sentence that there is something to read. What the desktop
 * begins with no code to await it is begun in the one `work` the entry hands in.
 */
export function compose(shell: Shell, work: Work, engine?: Engine): Desktop {
    const app = shell.app ?? product;
    let reached = engine;
    const reach = (): Engine => {
        reached ??= nextEngine(tauriTransport(work), windowTimer, app);
        return reached;
    };
    return {
        follow: (heard) =>
            reach().follow((line) => {
                heard(said(line, app));
                shell.drawn();
            }),
        machine,
        open: (page) => {
            const root = page?.querySelector<HTMLElement>('#desktop');
            return root
                ? open(root, { engine: reach(), shell, work }, questionsOf(app))
                : () => undefined;
        },
        system: shell.system,
    };
}
