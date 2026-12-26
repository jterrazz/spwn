// value: the end of a signal, as a promise that settles once it is aborted, and the letting go of its listener.
export function abortion(signal: AbortSignal): {
    readonly aborted: Promise<undefined>;
    readonly release: () => void;
} {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const told = (): void => {
        resolve(undefined);
    };
    if (signal.aborted) {
        told();
    }
    signal.addEventListener('abort', told, { once: true });
    return {
        aborted: promise,
        release: () => {
            signal.removeEventListener('abort', told);
        },
    };
}
