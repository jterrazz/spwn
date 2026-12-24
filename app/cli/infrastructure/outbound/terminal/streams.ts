import { dialBound } from '../engine/engine.ts';

type Stream = {
    readonly on: (event: 'error', heard: (error: Error) => void) => unknown;
    readonly write: (text: string) => unknown;
};

// invariant: a reader that closes a stream early, as `head` or `true` in a pipe, wanted no more of it: `gone` is
// called, and nothing more is written to it. Any other error of a stream is thrown as it is.
export function output(
    stream: Stream,
    gone: () => void,
): { readonly write: (text: string) => void } {
    let open = true;
    stream.on('error', (error) => {
        if (Reflect.get(error, 'code') !== 'EPIPE') {
            throw error;
        }
        open = false;
        gone();
    });
    return {
        write: (text) => {
            if (open) {
                stream.write(text);
            }
        },
    };
}

// invariant: the bound of the dial that asks whether the engine is open, let go when its signal is aborted.
export async function bound(cancelled: AbortSignal): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const timer = setTimeout(() => {
        resolve(undefined);
    }, dialBound);
    const cancel = (): void => {
        clearTimeout(timer);
        resolve(undefined);
    };
    cancelled.addEventListener('abort', cancel, { once: true });
    try {
        await promise;
    } finally {
        cancelled.removeEventListener('abort', cancel);
    }
}

// value: each second that passes, counted from one, until what it answers is called.
export function everySecond(tick: (seconds: number) => void): () => void {
    let seconds = 0;
    const timer = setInterval(() => {
        seconds += 1;
        tick(seconds);
    }, 1000);
    return () => {
        clearInterval(timer);
    };
}
