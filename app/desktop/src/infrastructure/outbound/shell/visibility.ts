import { listen } from '@tauri-apps/api/event';

import type { Visibility } from '../engine/visible.ts';

// invariant: install the listener before window_ready asks AppKit for its initial state.
export async function windowVisibility(
    page: EventTarget & { readonly hidden: boolean },
    observe: (report: (value: boolean) => void) => Promise<() => void> = async (report) =>
        await listen<boolean>('spwn-window-visible', ({ payload }) => {
            report(payload);
        }),
): Promise<Visibility & { readonly close: () => void }> {
    const listeners = new Set<(value: boolean) => void>();
    let onScreen = false;
    let visible = false;
    const update = (): void => {
        const next = onScreen && !page.hidden;
        if (next !== visible) {
            visible = next;
            for (const listener of listeners) {
                listener(visible);
            }
        }
    };
    const off = await observe((value) => {
        onScreen = value;
        update();
    });
    page.addEventListener('visibilitychange', update);
    return {
        current: () => visible,
        listen: (listener) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        close: () => {
            off();
            page.removeEventListener('visibilitychange', update);
        },
    };
}
