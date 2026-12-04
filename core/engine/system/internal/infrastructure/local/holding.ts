import { read } from 'node:fs';

import type { Hold } from '../../../contract/kernel.ts';

async function cancelled(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
    try {
        await reader.cancel();
    } catch {
        return;
    }
}

async function readOut(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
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
        ended: readOut(reader),
        release: async () => {
            await cancelled(reader);
        },
    };
}

// value: whether a read was refused only because the descriptor had nothing yet and does not wait.
function notReady(error: unknown): boolean {
    return error instanceof Error && 'code' in error && error.code === 'EAGAIN';
}

// value: one read of a descriptor as the system answers it: how many bytes it read, none at its end.
async function asked(fd: number, into: Uint8Array): Promise<number> {
    const { promise, reject, resolve } = Promise.withResolvers<number>();
    read(fd, into, 0, into.length, null, (error, count) => {
        if (error === null) {
            resolve(count);
            return;
        }
        reject(error);
    });
    return await promise;
}

// invariant: a read refused because the descriptor does not wait is asked again a moment later, in a loop that holds
// nothing of the reads before it, so a hold on such a descriptor costs the same however long it lasts (SMOKE-FIX's
// re-check finding 4).
async function readOnce(fd: number, into: Uint8Array): Promise<number> {
    for (;;) {
        try {
            return await asked(fd, into);
        } catch (error) {
            if (!notReady(error)) {
                throw error;
            }
        }
        await Bun.sleep(50);
    }
}

async function drained(fd: number): Promise<void> {
    const into = new Uint8Array(4096);
    try {
        for (let count = await readOnce(fd, into); count > 0; count = await readOnce(fd, into)) {
            continue;
        }
    } catch {
        return;
    }
}

// invariant: the stdin the process is held by is read by its descriptor, through `node:fs`, to its end, never as
// Bun's stream: on macOS that stream of a named pipe never ends once the last process that held its other end is gone,
// where the descriptor reads its end as the oracle's does (SMOKE-REAL's F2, plan amendment 108 (d)). Letting go ends
// the hold at once; a read still asked is left to the end of the process.
export function descriptor(fd: number): Hold {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    return {
        ended: Promise.race([drained(fd), promise]),
        release: async () => {
            resolve(undefined);
            await promise;
        },
    };
}
