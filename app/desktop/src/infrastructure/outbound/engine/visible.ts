import type { Follow, Read } from '../../../application/fleet/read.ts';

export type Visibility = {
    readonly current: () => boolean;
    readonly listen: (changed: (visible: boolean) => void) => () => void;
};

// invariant: visibility owns subscriptions only. An act and its answer outlive a hidden window.
export function whileVisible(
    visibility: undefined | Visibility,
    start: () => () => void,
): () => void {
    if (visibility === undefined) {
        return start();
    }
    let stop: (() => void) | undefined;
    const change = (visible: boolean): void => {
        if (visible) {
            stop ??= start();
        } else {
            stop?.();
            stop = undefined;
        }
    };
    const off = visibility.listen(change);
    change(visibility.current());
    return () => {
        off();
        change(false);
    };
}

// invariant: the first reader opens the feed. A late reader gets its current answer, and the final reader releases it.
export function shared<T>(
    follow: Follow<T>,
    visibility?: Visibility,
    empty?: () => void,
): Follow<T> {
    const listeners = new Set<(read: Read<T>) => void>();
    let close: (() => void) | undefined;
    let last: Read<T> | undefined;
    const open = (): (() => void) =>
        follow((read) => {
            last = read;
            for (const listener of listeners) {
                listener(read);
            }
        });
    return (heard) => {
        const listener = (read: Read<T>): void => {
            heard(read);
        };
        listeners.add(listener);
        if (listeners.size === 1) {
            close = whileVisible(visibility, open);
        } else if (last !== undefined) {
            heard(last);
        }
        return () => {
            if (listeners.delete(listener) && listeners.size === 0) {
                close?.();
                last = undefined;
                empty?.();
            }
        };
    };
}
