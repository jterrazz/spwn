import type { Picture } from '../../../application/gateway/shell.ts';

/** Where the webview keeps texts by key: its own `localStorage`, reached only when a text is kept or read. */
export type Store = () => Pick<Storage, 'getItem' | 'setItem'>;

export function webview(): Pick<Storage, 'getItem' | 'setItem'> {
    return globalThis.localStorage;
}

// invariant: a webview that refuses to keep anything keeps nothing, and the desktop opens as at first.
export function keep(store: Store, key: string, text: string): void {
    try {
        store().setItem(key, text);
    } catch {
        return;
    }
}

export function kept(store: Store, key: string): string | undefined {
    try {
        return store().getItem(key) ?? undefined;
    } catch {
        return undefined;
    }
}

/** The last picture of the machines, kept under its own `key` for one `build`, and heard for when the page closes. */
export function pictureOn(store: Store, key: string, build: string): Picture {
    return {
        build,
        closing: (then) => {
            globalThis.addEventListener('pagehide', then);
            return () => {
                globalThis.removeEventListener('pagehide', then);
            };
        },
        keep: (text) => {
            keep(store, key, text);
        },
        kept: () => kept(store, key),
    };
}
