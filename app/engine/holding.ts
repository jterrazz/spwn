// value: the end of the stream the engine is held by, read to its end; and the letting go of that read.
export function holding(stream: ReadableStream<Uint8Array> | undefined): {
    readonly ended: Promise<void>;
    readonly release: () => void;
} {
    if (stream === undefined) {
        return { ended: Promise.withResolvers<undefined>().promise, release: () => undefined };
    }
    const reader = stream.getReader();
    const read = async (): Promise<void> => {
        try {
            for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
                continue;
            }
        } catch {
            return;
        }
    };
    const cancelled = async (): Promise<void> => {
        try {
            await reader.cancel();
        } catch {
            return;
        }
    };
    return {
        ended: read(),
        release: () => {
            void cancelled();
        },
    };
}
