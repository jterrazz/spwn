import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { actNamed } from '../../../../application/fleet/underway.ts';
import { seatName } from '../../../../application/fleet/viewed.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { named } from '../../../../application/gateway/shell.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import type { Layering } from './held.ts';
import { Over } from './over.tsx';

/** What the window says when Quit Spwn waits on what runs: its title and its two answers. */
export const QUITTING = {
    cancel: 'Cancel and quit',
    title: 'Quit Spwn?',
    wait: 'Wait',
} as const;

/** The sentence of the question, naming each operation that runs, in the engine's labels, and the app that quits. */
export function quittingSaid(running: readonly string[], app: string): string {
    const listed = running.join(', ');
    return running.length === 1
        ? `${listed} is in progress. Quitting now cancels it; if you wait, ${app} quits by itself once it finishes.`
        : `${String(running.length)} operations are in progress: ${listed}. Quitting now cancels them; if you wait, ${app} quits by itself once they finish.`;
}

// value: how many operations the window holds that have not ended, which a quit that waits is held for.
export function runningIn(view: View): number {
    return view.operations.filter((one) => one.ended === undefined).length;
}

/** The answers to a quit that waits, in the name of the app that quits: wait for what runs, or cancel it and quit. */
export type Quit = {
    readonly app: string;
    readonly quit: () => void;
    readonly wait: () => void;
};

// invariant: a quit the owner chose to wait for stays asked while anything runs, and is handed to the shell once the
// invariant: window has seen the last of them end; one asked while the window
// invariant: holds nothing running is never quit on its own, since nothing it holds can end.
function useWaited(running: number, quit: (() => void) | undefined): () => void {
    const [waiting, waited] = useState(false);
    useEffect(() => {
        if (waiting && running === 0) {
            waited(false);
            quit?.();
        }
    }, [waiting, running, quit]);
    const count = useRef(running);
    count.current = running;
    return useMemo(
        () => () => {
            waited(count.current > 0);
        },
        [],
    );
}

// invariant: each Quit Spwn that waits because operations run is heard from the shell for the window's whole life and
// invariant: asked of the owner, naming what runs; the yes to cancel them is the shell's quit and
// invariant: nothing else quits. A shell that holds no engine hears none and answers none.
export function useQuitting(
    shell: Shell | undefined,
    running: number,
    layering: Pick<Layering, 'remember' | 'shown'>,
): Quit | undefined {
    const app = shell?.app;
    const quit = shell?.quit;
    const quitting = shell?.quitting;
    const { remember, shown } = layering;
    useEffect(
        () =>
            quitting?.((labels) => {
                remember();
                shown({ kind: 'quit', running: labels });
            }),
        [quitting, remember, shown],
    );
    const wait = useWaited(running, quit);
    return useMemo(
        () => (app === undefined || quit === undefined ? undefined : { app, quit, wait }),
        [app, quit, wait],
    );
}

// invariant: the question quits nothing by itself: Escape and its scrim leave it, Wait keeps the quit asked until
// invariant: what runs ends, and only Cancel and quit, the owner's yes, quits now; it opens on Wait, the answer that
// invariant: loses nothing.
export function Quitting({
    close,
    quit,
    running,
    view,
}: {
    readonly close: () => void;
    readonly quit: Quit;
    readonly running: readonly string[];
    readonly view: View;
}): ReactElement {
    const listed = running.map((label) => actNamed(label, (id) => seatName(view, id)));
    const wait = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        wait.current?.focus();
    }, []);
    return (
        <Over close={close}>
            <div
                aria-describedby="sh-d"
                aria-labelledby="sh-t"
                aria-modal="true"
                className="sheet enter"
                role="alertdialog"
            >
                <div className="sbody">
                    <h2 id="sh-t">{named(QUITTING.title, quit.app)}</h2>
                    <p id="sh-d">{quittingSaid(listed, quit.app)}</p>
                </div>
                <div className="ft">
                    <button
                        className="btn"
                        onClick={() => {
                            close();
                            quit.wait();
                        }}
                        ref={wait}
                        type="button"
                    >
                        {QUITTING.wait}
                    </button>
                    <button
                        className="btn dng"
                        onClick={() => {
                            close();
                            quit.quit();
                        }}
                        type="button"
                    >
                        {QUITTING.cancel}
                    </button>
                </div>
            </div>
        </Over>
    );
}
