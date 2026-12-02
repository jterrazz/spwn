import { describe, expect, test } from 'vitest';

import { reached } from '../engine.ts';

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
});
