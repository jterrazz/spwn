import { background, withMaintenance } from '../context.ts';
import { yielding } from '../yielding.ts';

// value: an engine whose guests are free, and what an act that wants them asks of whoever holds them.
function engine() {
    const at = { asks: () => false, let: 0 };
    const context = withMaintenance(background(), (_, gives = () => false) => {
        at.asks = gives;
        return () => {
            at.let += 1;
        };
    });
    return { at, context };
}

describe('yielding', () => {
    test('an act that asks in the middle of a write waits for that write alone', async () => {
        // Given - a work of two writes
        const { at, context } = engine();
        const wrote: string[] = [];

        // When - an act asks during the first
        const gave: boolean[] = [];
        const done = await yielding(context, ['macos'], async ({ writing }) => {
            await writing(async () => {
                gave.push(at.asks());
                await Promise.resolve(wrote.push('one'));
            });
            await writing(async () => {
                await Promise.resolve(wrote.push('two'));
            });
        });

        // Then - the first ended whole, the second never began, and the guests were let go
        expect([gave, wrote, done, at.let]).toStrictEqual([[false], ['one'], false, 1]);
    });

    test('a work that ends or fails by itself says so, and lets go', async () => {
        // Given - an engine nobody asks anything of
        const { at, context } = engine();

        // When - a work ends, another fails, and a third finds its guest held
        const done = await yielding(context, ['macos'], async ({ writing }) => {
            await writing(async () => {
                await Promise.resolve();
            });
        });
        const failed = yielding(context, ['macos'], async () => {
            await Promise.reject(new Error('no'));
        });

        // Then - each is told apart
        await expect(failed).rejects.toThrow('no');
        const held = await yielding(background(), ['macos'], async () => {
            await Promise.resolve();
        });
        expect([done, held, at.let]).toStrictEqual([true, false, 2]);
    });
});
