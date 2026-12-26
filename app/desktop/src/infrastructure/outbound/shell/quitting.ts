import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

import { labelSaid } from '../../../application/fleet/underway.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import type { Work } from '../../../application/gateway/work.ts';

// value: the event the process tells when Quit Spwn waits on the operations that run (`next.rs`, `QUIT_ASKED`).
const QUIT_ASKED = 'spwn-quit-asked';

/** The labels a quit that waits names, in words whatever the engine wrote; none of a payload that is no list of labels. */
export function runningOf(payload: unknown): readonly string[] {
    return Array.isArray(payload) &&
        payload.every((one: unknown): one is string => typeof one === 'string')
        ? payload.map(labelSaid)
        : [];
}

// invariant: each quit that waits is heard from the process while the window listens, begun in `work`; a stop hears no
// invariant: more, even of a listen that is still being set up, and outside the process nothing is ever heard.
function quittingIn(work: Work): NonNullable<Shell['quitting']> {
    return (heard) => {
        let stopped = false;
        let unlisten: (() => void) | undefined;
        work.begin(async () => {
            try {
                const listening = await listen<unknown>(QUIT_ASKED, (event) => {
                    const running = runningOf(event.payload);
                    if (!stopped && running.length > 0) {
                        heard(running);
                    }
                });
                if (stopped) {
                    listening();
                } else {
                    unlisten = listening;
                }
            } catch {
                return;
            }
        });
        return () => {
            stopped = true;
            unlisten?.();
        };
    };
}

// invariant: the owner's yes to quit while operations run is handed to the process, which asks the engine's quit and
// invariant: exits; outside the process nothing answers, and nothing quits.
async function quitted(): Promise<void> {
    try {
        await invoke('next_quit');
    } catch {
        return;
    }
}

/** What Quit Spwn asks of the window through the process of macOS, begun in `work`. */
export function quitIn(work: Work): Pick<Shell, 'quit' | 'quitting'> {
    return {
        quit: () => {
            work.begin(quitted);
        },
        quitting: quittingIn(work),
    };
}
