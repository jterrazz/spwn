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
            probing
                ? async (counts) => {
                      await measured(seen, counts);
                  }
                : undefined,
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

// value: how often a seen window reads its clock, and how late that reading says the Mac slept.
const BEAT = 4000;
const SLEPT = 30_000;

const now = (timer: Timer): number => timer.now?.().getTime() ?? Date.now();

// invariant: a sleep stops this clock with the others and may raise no event, so its first late beat says the wake.
function beating(timer: Timer, woke: () => void) {
    let stop: (() => void) | undefined;
    function beat() {
        const due = now(timer) + BEAT;
        stop = timer.after(BEAT, () => {
            if (now(timer) - due > SLEPT) {
                woke();
            } else {
                beat();
            }
        });
    }
    return (shown: boolean): void => {
        stop?.();
        stop = undefined;
        if (shown) {
            beat();
        }
    };
}

function pageMotion(page: Page, work: Work, clock: Timer) {
    const timer = countedTimer(clock);
    const listeners = new Set<(value: boolean) => void>();
    let visible = false;
    motion(page, false);
    return {
        timer,
        current: () => visible,
        listen: (listener: (value: boolean) => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        update: (next: boolean, probe: Probe | undefined) => {
            if (next !== visible) {
                visible = next;
                motion(page, next);
                for (const listener of listeners) {
                    listener(visible);
                }
            }
            if (probe !== undefined) {
                work.begin(async () => {
                    await probe(timer.counts());
                });
            }
        },
    };
}

// invariant: install the listener before window_ready asks AppKit for its initial state.
export async function windowVisibility(
    page: Page,
    work: Work,
    observe: (report: Report) => Promise<() => void> = native,
    clock: Timer = windowTimer,
): Promise<Visibility & { readonly close: () => void; readonly timer: Timer }> {
    const { timer, current, listen: subscribe, update } = pageMotion(page, work, clock);
    let onScreen = false;
    let serial = 0;
    let probe: Probe | undefined;
    let confirm: Current | undefined;
    const refresh = (): void => {
        serial += 1;
        const latest = serial;
        const check = confirm;
        if (onScreen && !page.hidden && check !== undefined) {
            // invariant: queued document and AppKit reveals need the current native state before resuming.
            work.begin(async () => {
                await checked(check, (fresh) => {
                    if (latest === serial) {
                        onScreen = fresh;
                        update(onScreen && !page.hidden, probe);
                    }
                });
            });
        } else {
            update(onScreen && !page.hidden, probe);
        }
    };
    // invariant: a wake is a hide then a reveal, so every reader starts again as it does for a window seen again.
    const beats = beating(timer, () => {
        update(false, undefined);
        refresh();
    });
    const still = subscribe(beats);
    const off = await observe((value, fresh, sample) => {
        onScreen = value;
        confirm = fresh;
        probe = sample;
        refresh();
    });
    page.addEventListener('visibilitychange', refresh);
    return {
        timer,
        current,
        listen: subscribe,
        close: () => {
            serial += 1;
            still();
            beats(false);
            off();
            page.removeEventListener('visibilitychange', refresh);
        },
    };
}
