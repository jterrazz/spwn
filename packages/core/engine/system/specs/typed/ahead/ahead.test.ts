import { typing } from '../../../internal/application/typing.ts';

const encoder = new TextEncoder();

// value: a terminal whose clock a wait moves on, and where each piece of what is struck ahead comes in that many
// milliseconds after the one before it was taken; then the line a person types, in two halves.
function terminal(pieces: readonly number[]) {
    const left = [...pieces];
    const line = ['no', ' thanks\n'];
    let now = 0;
    let taken = 0;
    const clock = {
        now: () => now,
        timer: async (at: number) => {
            now = await Promise.resolve(Math.max(now, at));
        },
    };
    const ahead = async () => {
        const came = await Promise.resolve(now - taken >= (left[0] ?? Number.POSITIVE_INFINITY));
        if (came) {
            left.shift();
            taken = now;
        }
        return { value: came ? 4 : 0 };
    };
    const typed = async () =>
        await Promise.resolve({ value: encoder.encode(line.shift() ?? 'read too far\n') });
    const kernel = { clock, named: (errno: number) => `E${errno}`, self: { typed } };
    return { ahead, clock, kernel, left };
}

describe('ahead', () => {
    test.each([
        [[], false],
        [[0], true],
        [[220], true],
        [[0, 0, 0, 0, 0, 0, 0], true],
        [[0, 220, 0, 220], true],
    ])(
        'pieces struck ahead %j ms apart are all taken, whether any came is told as %p, and the next line is heard whole',
        async (pieces, came) => {
            // Given - what comes in at a terminal before its question
            const { ahead, clock, kernel, left } = terminal(pieces);
            const keys = await typing(kernel, async () => await Promise.resolve({ ahead }));

            // When - what was typed ahead is let go, then a person types
            const told = await keys.dropped();
            const heard = await keys.line();

            // Then - their line alone is read, and they did not wait long after the last piece
            expect({ heard, left, told }).toStrictEqual({
                heard: 'no thanks',
                left: [],
                told: came,
            });
            expect(clock.now() - pieces.reduce((sum, one) => sum + one, 0)).toBeLessThan(300);
        },
    );

    test('an input that never ends is asked nothing, after three seconds', async () => {
        // Given - a program that types yes for ever, 25 ms apart
        const { ahead, clock, kernel } = terminal(Array.from({ length: 1000 }, () => 25));
        const keys = await typing(kernel, async () => await Promise.resolve({ ahead }));

        // When - what was typed ahead is let go
        const refused = await keys.dropped().catch(String);

        // Then - it ends by saying so
        expect(refused).toBe('Error: what was typed ahead does not end');
        expect(clock.now()).toBeGreaterThanOrEqual(3000);
        expect(clock.now()).toBeLessThan(3100);
    });

    test('a terminal the system lets nothing go of is asked nothing', async () => {
        // Given - a system that refuses, by a number
        const { kernel } = terminal([]);
        const refusing = { ahead: async () => await Promise.resolve({ errno: 5 }) };
        const keys = await typing(kernel, async () => await Promise.resolve(refusing));

        // When - what was typed ahead is let go
        const refused = await keys.dropped().catch(String);

        // Then - it ends by the word of the system
        expect(refused).toBe('Error: the system does not let go what was typed: E5');
    });
});
