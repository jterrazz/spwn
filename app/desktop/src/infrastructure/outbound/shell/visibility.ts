import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

import type { Work } from '../../../application/gateway/work.ts';
import { countedTimer, windowTimer } from '../engine/tauri.ts';
import type { Visibility } from '../engine/visible.ts';
import type { Timer } from '../engine/watched.ts';

type Page = EventTarget & {
    readonly hidden: boolean;
    readonly documentElement?: {
        readonly classList: { readonly toggle: (name: string, set: boolean) => void };
    };
};
type Current = () => Promise<boolean>;
type Probe = (counts: readonly number[]) => Promise<void>;
type Report = (shown: boolean, current?: Current, probe?: Probe) => void;

// invariant: probe only on a visibility event, never on a timer. No page contents leave the webview.
async function measured(seen: number, counts: readonly number[]): Promise<void> {
    const animations = document.getAnimations();
    const stats = [
        Number(document.hidden),
        Number(!document.documentElement.classList.contains('window-paused')),
        animations.filter((animation) => animation.playState === 'running').length,
        animations.filter((animation) => animation.playState === 'paused').length,
        document.querySelectorAll('canvas').length,
        ...counts,
    ];
    try {
        await invoke('window_ready', { seen, stats });
    } catch {
        return;
    }
}

async function native(report: Report): Promise<() => void> {
    return await listen<[boolean, number, boolean]>('spwn-window-visible', ({ payload }) => {
        const [shown, seen, probing] = payload;
        report(
            shown,
            async () => await invoke<boolean>('window_ready', { seen, stats: null }),
            probing ? async (counts) => await measured(seen, counts) : undefined,
        );
    });
}

// invariant: a failed readiness query never authorizes a reveal.
async function checked(current: Current, accept: (fresh: boolean) => void): Promise<void> {
    let fresh: boolean;
    try {
        fresh = await current();
    } catch {
        fresh = false;
    }
    accept(fresh);
}

function motion(page: Page, visible: boolean): void {
    page.documentElement?.classList.toggle('window-paused', !visible);
    page.dispatchEvent(new Event('spwn-window-change'));
}

// invariant: install the listener before window_ready asks AppKit for its initial state.
export async function windowVisibility(
    page: Page,
    work: Work,
    observe: (report: Report) => Promise<() => void> = native,
): Promise<Visibility & { readonly close: () => void; readonly timer: Timer }> {
    const timer = countedTimer(windowTimer);
    const listeners = new Set<(value: boolean) => void>();
    let onScreen = false;
    let visible = false;
    let serial = 0;
    let probe: Probe | undefined;
    motion(page, false);
    const update = (): void => {
        const next = onScreen && !page.hidden;
        if (next !== visible) {
            visible = next;
            motion(page, next);
            for (const listener of listeners) {
                listener(visible);
            }
        }
        const sample = probe;
        if (sample !== undefined) {
            work.begin(async () => await sample(timer.counts()));
        }
    };
    let confirm: Current | undefined;
    const refresh = (): void => {
        serial += 1;
        const latest = serial;
        const current = confirm;
        if (onScreen && !page.hidden && current !== undefined) {
            // invariant: queued document and AppKit reveals need the current native state before resuming.
            work.begin(async () => {
                await checked(current, (fresh) => {
                    if (latest === serial) {
                        onScreen = fresh;
                        update();
                    }
                });
            });
        } else {
            update();
        }
    };
    const off = await observe((value, current, check) => {
        onScreen = value;
        confirm = current;
        probe = check;
        refresh();
    });
    page.addEventListener('visibilitychange', refresh);
    return {
        timer,
        current: () => visible,
        listen: (listener) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        close: () => {
            serial += 1;
            off();
            page.removeEventListener('visibilitychange', refresh);
        },
    };
}
