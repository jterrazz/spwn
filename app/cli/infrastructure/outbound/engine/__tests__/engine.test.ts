import type { Handler } from '@spwn/core/kernel/call/call';
import { bind } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import type { Dialled } from '@spwn/core/kernel/command/lines';
import { background } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';
import { describe, expect, test } from 'vitest';

import { reached, Socket } from '../engine.ts';

// value: a call that destroys, and names its word, as the memory's reset does.
function reset(): Handler {
    return bind(
        {
            answers: wire.document('', {}),
            confirm: () => ({ consequence: 'everything' }),
            errors: [],
            example: 'memory reset --confirm reset',
            inputs: {},
            mark: 'confirm',
            name: 'memory.reset',
            summary: 'Empty the memory.',
            word: 'reset',
        },
        async () => await Promise.resolve({}),
    );
}

// value: a dial that opens a connection the engine never answers on, and keeps every line written to it.
function recording(written: string[]): (path: string) => Promise<Dialled> {
    const decoder = new TextDecoder();
    const answered: Uint8Array[] = [];
    return async () =>
        await Promise.resolve({
            close: () => {
                answered.length = 0;
            },
            read: async () => await Promise.resolve(answered.shift()),
            write: (bytes: Uint8Array) => {
                written.push(decoder.decode(bytes));
            },
        });
}

// value: a bound that never tells, so an engine is open whenever its dial opens.
async function untold(): Promise<void> {
    const { promise } = Promise.withResolvers<undefined>();
    await promise;
}

// value: what a command typed through the socket wrote to the engine, and whether it was refused.
async function typed(
    ...words: readonly string[]
): Promise<readonly [written: readonly string[], refused: boolean]> {
    const written: string[] = [];
    const socket = new Socket({
        bound: untold,
        dial: recording(written),
        path: 'engine.sock',
        program: new Program({
            calls: [reset()],
            name: 'spwn-next',
        }),
    });
    try {
        await socket.ask(background(), words, () => undefined);
    } catch {
        return [written, true];
    }
    return [written, false];
}

// value: a connection that counts the times it was closed.
function connection(): { readonly close: () => void; readonly closed: () => number } {
    let times = 0;
    return {
        close: () => {
            times += 1;
        },
        closed: () => times,
    };
}

// value: a bound that ends only when its signal is aborted, which keeps the signal it was handed.
function held(): {
    readonly bound: (cancelled: AbortSignal) => Promise<void>;
    readonly signal: () => AbortSignal | undefined;
} {
    let kept: AbortSignal | undefined;
    return {
        bound: async (cancelled) => {
            kept = cancelled;
            const { promise, resolve } = Promise.withResolvers<undefined>();
            cancelled.addEventListener('abort', () => {
                resolve(undefined);
            });
            await promise;
        },
        signal: () => kept,
    };
}

// value: a bound already told.
async function told(): Promise<void> {
    await Promise.resolve();
}

describe('engine', () => {
    test('the engine is open when a dial to its socket opens, and that connection is closed', async () => {
        // Given - a dial that opens at once under a bound that never tells, and a socket with no path
        const opened = connection();
        const waiting = held();
        const answers = [
            await reached('engine.sock', waiting.bound, async () => await Promise.resolve(opened)),
            await reached('', waiting.bound, async () => await Promise.resolve(opened)),
        ];

        // Then - the first is open, its connection closed once, and the bound's wait let go
        expect([answers, opened.closed(), waiting.signal()?.aborted]).toStrictEqual([
            [true, false],
            1,
            true,
        ]);
    });

    test('a dial that fails, or does not end within its bound, finds Spwn closed', async () => {
        // Given - a dial that is refused, and one that never ends under a bound already told
        const { promise: never } = Promise.withResolvers<never>();
        const answers = [
            await reached(
                'engine.sock',
                held().bound,
                async () => await Promise.reject(new Error('refused')),
            ),
            await reached('engine.sock', told, async () => await never),
        ];

        // Then - both are closed
        expect(answers).toStrictEqual([false, false]);
    });

    test('a connection that opens after the bound is still closed', async () => {
        // Given - a dial that opens only once the bound has told
        const shut = Promise.withResolvers<number>();
        let closed = 0;
        const opened = {
            close: () => {
                closed += 1;
                shut.resolve(closed);
            },
        };
        const gate = Promise.withResolvers<typeof opened>();
        const answer = await reached('engine.sock', told, async () => await gate.promise);
        const before = closed;
        gate.resolve(opened);

        // Then - the bound answered first, closed, and the late connection was closed once it opened
        expect([answer, before, await shut.promise]).toStrictEqual([false, 0, 1]);
    });

    // invariant: a destructive command asks for its typed word: a `--yes` given to a call that names its word is
    // refused before the call crosses the socket, so the engine is never asked it.
    test('a yes given to a call that names its word never reaches the engine', async () => {
        // Given - an engine open on its socket, which declares the reset of the memory, named by `reset`

        // When - the reset is typed with `--yes`, then with its word
        const [yes, refused] = await typed('memory', 'reset', '--yes');
        const [worded] = await typed('memory', 'reset', '--confirm', 'reset');

        // Then - the yes is refused and writes nothing, and the word typed crosses as one line
        expect([yes, refused]).toStrictEqual([[], true]);
        expect(worded).toHaveLength(1);
    });
});
