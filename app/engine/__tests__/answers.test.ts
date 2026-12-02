import { answers } from '../answers.ts';

// value: a connection that counts the times it was ended.
function connection(): { readonly end: () => void; readonly ended: () => number } {
    let times = 0;
    return {
        end: () => {
            times += 1;
        },
        ended: () => times,
    };
}

// value: a wait on the clock of the proof's process.
async function wait(ms: number): Promise<void> {
    await Bun.sleep(ms);
}

describe('answers', () => {
    test('the wait of the bound is let go once the dial is told', async () => {
        // Given - a wait that ends only when it is let go, and a dial that opens at once
        const letGo: boolean[] = [];
        const held = async (_ms: number, cancelled?: AbortSignal): Promise<void> => {
            const { promise, resolve } = Promise.withResolvers<undefined>();
            cancelled?.addEventListener('abort', () => {
                letGo.push(true);
                resolve(undefined);
            });
            await promise;
        };
        const told = await answers('engine.sock', {
            dial: async () => await Promise.resolve(connection()),
            wait: held,
        });

        // Then - it answered, and its wait was let go
        expect([told, letGo]).toStrictEqual([true, [true]]);
    });

    test('a socket answers when a dial opens, and its connection is ended', async () => {
        // Given - a dial that opens at once
        const opened = connection();
        const told = await answers('engine.sock', {
            dial: async () => await Promise.resolve(opened),
            wait,
        });

        // Then - it answers, and the connection was ended once
        expect([told, opened.ended()]).toStrictEqual([true, 1]);
    });

    test('a socket does not answer when a dial fails', async () => {
        // Given - a dial that is refused
        const told = await answers('engine.sock', {
            dial: async () => await Promise.reject(new Error('refused')),
            wait,
        });

        // Then - nothing answers
        expect(told).toBe(false);
    });

    test('a dial that neither opens nor fails within its bound counts as an answer, never as a socket to take away', async () => {
        // Given - a dial that never ends, bound to ten milliseconds
        const { promise: never } = Promise.withResolvers<never>();
        const told = await answers('engine.sock', {
            bound: 10,
            dial: async () => await never,
            wait,
        });

        // Then - it is told by the bound, as an answer
        expect(told).toBe(true);
    });

    test('a connection that opens after the bound is still ended', async () => {
        // Given - a dial that opens only once a bound of ten milliseconds has told
        const shut = Promise.withResolvers<number>();
        let ended = 0;
        const opened = {
            end: () => {
                ended += 1;
                shut.resolve(ended);
            },
        };
        const gate = Promise.withResolvers<typeof opened>();
        const told = await answers('engine.sock', {
            bound: 10,
            dial: async () => await gate.promise,
            wait,
        });
        const before = ended;
        gate.resolve(opened);

        // Then - the bound answered first, and the late connection was ended once it opened
        expect([told, before, await shut.promise]).toStrictEqual([true, 0, 1]);
    });
});
