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

describe('answers', () => {
    test('a socket answers when a dial opens, and its connection is ended', async () => {
        // Given - a dial that opens at once
        const opened = connection();
        const told = await answers('engine.sock', async () => await Promise.resolve(opened));

        // Then - it answers, and the connection was ended once
        expect([told, opened.ended()]).toStrictEqual([true, 1]);
    });

    test('a socket does not answer when a dial fails', async () => {
        // Given - a dial that is refused
        const told = await answers(
            'engine.sock',
            async () => await Promise.reject(new Error('refused')),
        );

        // Then - nothing answers
        expect(told).toBe(false);
    });

    test('a dial that neither opens nor fails within its bound counts as an answer, never as a socket to take away', async () => {
        // Given - a dial that never ends, bound to ten milliseconds
        const { promise: never } = Promise.withResolvers<never>();
        const told = await answers('engine.sock', async () => await never, 10);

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
        const told = await answers('engine.sock', async () => await gate.promise, 10);
        const before = ended;
        gate.resolve(opened);

        // Then - the bound answered first, and the late connection was ended once it opened
        expect([told, before, await shut.promise]).toStrictEqual([true, 0, 1]);
    });
});
