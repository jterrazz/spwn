// value: a wait that ends once the signal is aborted, and the letting go of its listener.
export function abortion(signal: AbortSignal): readonly [Promise<void>, () => void] {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const ended = (): void => {
        resolve(undefined);
    };
    if (signal.aborted) {
        ended();
    }
    signal.addEventListener('abort', ended, { once: true });
    return [
        promise,
        () => {
            signal.removeEventListener('abort', ended);
        },
    ];
}
