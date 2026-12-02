import type { Hold } from '../../../contract/kernel.ts';

async function cancelled(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
    try {
        await reader.cancel();
    } catch {
        return;
    }
}

async function read(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
    try {
        for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
            continue;
        }
    } catch {
        return;
    }
}

// value: the end of the stream the process is held by, read to its end; and the letting go of that read, which ends
// it.
export function holding(stream: ReadableStream<Uint8Array>): Hold {
    const reader = stream.getReader();
    return {
        ended: read(reader),
        release: async () => {
            await cancelled(reader);
        },
    };
}
