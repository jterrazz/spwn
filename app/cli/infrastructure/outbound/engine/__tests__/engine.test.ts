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

describe('engine', () => {
    test('the engine is open when a dial to its socket opens, and that connection is closed', async () => {
        // Given - a dial that opens at once, and a socket with no path
        const opened = connection();
        const told = [
            await reached('engine.sock', async () => await Promise.resolve(opened)),
            await reached('', async () => await Promise.resolve(opened)),
        ];

        // Then - the first is open and its connection closed once; with no path, nothing is dialled
        expect([told, opened.closed()]).toStrictEqual([[true, false], 1]);
    });

    test('a dial that fails, or does not end within its bound, finds Spwn closed', async () => {
        // Given - a dial that is refused, and one that never ends, bound to ten milliseconds
        const { promise: never } = Promise.withResolvers<never>();
        const told = [
            await reached('engine.sock', async () => await Promise.reject(new Error('refused'))),
            await reached('engine.sock', async () => await never, 10),
        ];

        // Then - both are closed
        expect(told).toStrictEqual([false, false]);
    });

    test('a connection that opens after the bound is still closed', async () => {
        // Given - a dial that opens only once a bound of ten milliseconds has told
        const shut = Promise.withResolvers<number>();
        let closed = 0;
        const opened = {
            close: () => {
                closed += 1;
                shut.resolve(closed);
            },
        };
        const gate = Promise.withResolvers<typeof opened>();
        const told = await reached('engine.sock', async () => await gate.promise, 10);
        const before = closed;
        gate.resolve(opened);

        // Then - the bound answered first, closed, and the late connection was closed once it opened
        expect([told, before, await shut.promise]).toStrictEqual([false, 0, 1]);
    });
});
