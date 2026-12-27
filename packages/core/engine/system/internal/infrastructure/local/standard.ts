import { closeSync, constants, openSync, read, writeSync } from 'node:fs';

import type { Answer, Signal, Standard } from '../../../contract/kernel.ts';
import type { Numbering } from './answered.ts';

// invariant: this process's input is read through one reader, taken once; its output is written whole, each write
// settled once the system took it, a refusal numbered as the system numbers it.
export function standard(numbered: Numbering['numbered']): Standard {
    const reader = Bun.stdin.stream().getReader();
    return {
        read: async () => {
            const next = await reader.read();
            return next.done ? undefined : next.value;
        },
        write: async (bytes) => {
            const { promise, resolve } = Promise.withResolvers<
                { errno: number } | { value: undefined }
            >();
            process.stdout.write(bytes, (error) => {
                resolve(
                    error === null || error === undefined
                        ? { value: undefined }
                        : { errno: numbered(error) },
                );
            });
            return await promise;
        },
    };
}

// value: the most bytes one read of what is typed answers, the longest line a terminal holds before it is ended.
const longest = 4096;

// invariant: what is typed is read by one call of the system for each time it is asked, never by the reader of the
// standard input, which takes what follows before anyone asks for it.
export async function typed(numbered: Numbering['numbered']): Promise<Answer<Uint8Array>> {
    const { promise, resolve } = Promise.withResolvers<Answer<Uint8Array>>();
    const bytes = new Uint8Array(longest);
    read(0, bytes, 0, longest, null, (error, count) => {
        resolve(error === null ? { value: bytes.subarray(0, count) } : { errno: numbered(error) });
    });
    return await promise;
}

// invariant: the terminal is opened by the name the system gives a process its own by, written, and closed at once, so
// nothing of it is held; it never becomes the terminal of a process that has none.
export function shown(numbered: Numbering['numbered'], bytes: Uint8Array): Answer<undefined> {
    try {
        const fd = openSync('/dev/tty', constants.O_WRONLY + constants.O_NOCTTY);
        try {
            writeSync(fd, bytes);
        } finally {
            closeSync(fd);
        }
        return { value: undefined };
    } catch (error) {
        return { errno: numbered(error) };
    }
}

// invariant: a handler is told the signals it is handed, and only those: every other keeps the system's own way, so the
// engine is ended by a hang-up as the system ends a process, and the child of a plan gives its rights back first.
export function signalled<Told extends Signal>(
    among: readonly Told[],
    handler: (signal: Told) => void,
): () => void {
    const listening = among.map((signal) => {
        const told = (): void => {
            handler(signal);
        };
        process.on(signal, told);
        return { signal, told };
    });
    return () => {
        for (const { signal, told } of listening) {
            process.off(signal, told);
        }
    };
}
