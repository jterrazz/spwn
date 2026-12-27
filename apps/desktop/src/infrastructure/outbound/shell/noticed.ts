import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

import { NOTICED } from '../../../application/gateway/shell.ts';
import type { Noticed, Shell } from '../../../application/gateway/shell.ts';
import type { Work } from '../../../application/gateway/work.ts';

// value: the event the process tells when a notice is clicked (`notices.rs`, `OPENED`).
const OPENED = 'spwn-notice-opened';

/** What a clicked notice spoke of, as the process hands it; none of a kind the window does not know. */
export function noticedOf(said: unknown): Noticed | undefined {
    if (typeof said !== 'object' || said === null) {
        return undefined;
    }
    const kind: unknown = Reflect.get(said, 'kind');
    const machine: unknown = Reflect.get(said, 'machine');
    const known = NOTICED.find((one) => one === kind);
    return known === undefined
        ? undefined
        : { kind: known, ...(typeof machine === 'string' && machine !== '' ? { machine } : {}) };
}

// invariant: the process holds the last notice clicked until the window takes it, once. The window takes it as it starts
// invariant: to listen, so a click that opened the window is heard, and again at each event; the event itself says
// invariant: nothing. A stop hears no more, even of a listen still being set up, and outside the process nothing is.
/** What the window hears of a notice clicked in macOS, begun in `work`. */
export function noticedIn(work: Work): Required<Pick<Shell, 'noticed'>> {
    return {
        noticed: (heard) => {
            let stopped = false;
            let unlisten: (() => void) | undefined;
            const take = async (): Promise<void> => {
                const about = noticedOf(await invoke('notices_opened'));
                if (!stopped && about !== undefined) {
                    heard(about);
                }
            };
            const taking = async (): Promise<void> => {
                try {
                    await take();
                } catch {
                    return;
                }
            };
            work.begin(async () => {
                try {
                    const listening = await listen(OPENED, () => {
                        work.begin(taking);
                    });
                    if (stopped) {
                        listening();
                        return;
                    }
                    unlisten = listening;
                } catch {
                    return;
                }
                await taking();
            });
            return () => {
                stopped = true;
                unlisten?.();
            };
        },
    };
}
