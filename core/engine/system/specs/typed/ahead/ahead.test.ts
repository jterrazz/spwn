import { typing } from '../../../internal/application/typing.ts';

const encoder = new TextEncoder();

// value: a terminal whose queue holds one line at a time, as many as `struck` says coming in behind it, each once the
// one before is let go; a clock a wait moves on; and the lines a person strikes once they are asked.
function terminal(struck: number) {
    const held = { left: struck, now: 0, queue: struck > 0 ? 'yes\n' : '' };
    const waiting: ((line: string) => void)[] = [];
    const strike = (line: string): void => {
        const waits = waiting.shift();
        if (waits === undefined) {
            held.queue += line;
        } else {
            waits(line);
        }
    };
    const next = async (): Promise<string> => {
        if (held.queue !== '') {
            const line = held.queue;
            held.queue = '';
            return line;
        }
        return await new Promise((resolve) => {
            waiting.push(resolve);
        });
    };
    const kernel = {
        clock: {
            now: () => held.now,
            timer: async (at: number) => {
                await Bun.sleep(1);
                held.now = Math.max(held.now, at);
            },
        },
        named: String,
        self: { typed: async () => ({ value: encoder.encode(await next()) }) },
    };
    const door = async () =>
        await Promise.resolve({
            tcflush: async () => {
                held.queue = '';
                if (held.left > 1) {
                    held.left -= 1;
                    strike('yes\n');
                }
                return await Promise.resolve({ value: undefined });
            },
        });
    return { door, held, kernel, strike };
}

describe('ahead', () => {
    test.each([0, 1, 2, 7])(
        '%d lines struck ahead, each behind the one before, are all let go, and the next one typed is heard whole',
        async (struck) => {
            // Given - lines that come into the queue of the terminal as it is emptied
            const { door, held, kernel, strike } = terminal(struck);
            const keys = await typing(kernel, door);

            // When - what was typed ahead is let go, then a person types
            await keys.dropped();
            strike('no');
            strike(' thanks\n');

            // Then - their line alone is read, its first letter with it
            const heard = await keys.line();
            expect(heard).toBe('no thanks');
            expect(held.left).toBeLessThan(2);
        },
    );

    test('an input that never ends is asked nothing, after a bounded wait', async () => {
        // Given - a program that types yes for ever
        const { door, held, kernel } = terminal(Number.POSITIVE_INFINITY);
        const timed = {
            ...kernel,
            clock: { ...kernel.clock, now: () => (held.now += 1) },
        };
        const keys = await typing(timed, door);

        // When - what was typed ahead is let go
        const refused = await keys.dropped().catch((error: unknown) => error);

        // Then - it ends by saying so
        expect(String(refused)).toBe('Error: what was typed ahead does not end');
    });
});
