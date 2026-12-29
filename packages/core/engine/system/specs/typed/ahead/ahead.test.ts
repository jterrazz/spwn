import { typing } from '../../../internal/application/typing.ts';

const encoder = new TextEncoder();

// value: a terminal whose queue holds one line at a time, as many as `struck` says coming in behind it, each once the
// one before is let go; a clock a wait moves on; and the lines a person strikes once they are asked. A Mac wakes the one
// who writes before it empties the queue, so a line comes in there only when what is let go was empty already. On a
// `late` Mac, one under load, a read that waits takes that line at once and gives it a moment after.
function terminal(struck: number, system: 'late' | 'linux' | 'mac' = 'linux') {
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
                const wakes = system === 'linux' || held.queue === '';
                held.queue = '';
                if (wakes && held.left > 1) {
                    held.left -= 1;
                    if (system === 'late' && waiting.length > 0) {
                        setTimeout(waiting.shift() ?? strike, 0, 'yes\n');
                    } else {
                        strike('yes\n');
                    }
                }
                return await Promise.resolve({ value: undefined });
            },
        });
    return { door, held, kernel, strike };
}

describe('ahead', () => {
    test.each([
        [0, 'linux'],
        [1, 'linux'],
        [2, 'linux'],
        [7, 'linux'],
        [1, 'mac'],
        [2, 'mac'],
        [7, 'mac'],
        [3, 'late'],
        [7, 'late'],
    ] as const)(
        '%d lines struck ahead at a terminal of %s, each behind the one before, are all let go, and the next one typed is heard whole',
        async (struck, system) => {
            // Given - lines that come into the queue of the terminal as it is emptied
            const { door, held, kernel, strike } = terminal(struck, system);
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
