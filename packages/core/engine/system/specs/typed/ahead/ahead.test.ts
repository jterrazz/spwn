import { typing } from '../../../internal/application/typing.ts';

const encoder = new TextEncoder();

// value: a terminal whose queue holds one line at a time, as many as `struck` says coming in behind it, each once the
// one who writes was woken; a clock the waits move on, one after the other and the nearest first; and the lines a
// person strikes once they are asked. A read wakes the one who writes, whatever it found, and so does letting go. But a
// Mac wakes them before it empties the queue: when that one held a line, they find it full and sleep on. Under load, a
// line comes in `slow` milliseconds after they were woken, and a read, which takes it as soon as it is there, gives it
// `late` milliseconds after.
function terminal(struck: number, system: 'linux' | 'mac' = 'linux', slow = 0, late = 0) {
    const held = { left: struck, now: 0, open: 0, queue: struck > 0 ? 'yes\n' : '', woken: false };
    const timers: { readonly at: number; readonly ends: (value: undefined) => void }[] = [];
    let turn = Promise.resolve();
    const ended = async (before: Promise<void>): Promise<void> => {
        await before;
        await Bun.sleep(1);
        const nearest = timers.shift();
        held.now = Math.max(held.now, nearest?.at ?? 0);
        nearest?.ends(undefined);
    };
    const timer = async (at: number): Promise<void> => {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        timers.push({ at, ends: resolve });
        timers.sort((one, other) => one.at - other.at);
        turn = ended(turn);
        await promise;
    };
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
    const given = async (line: string): Promise<Uint8Array> => {
        await (late > 0 && timer(held.now + late));
        return encoder.encode(line);
    };
    const comes = async (): Promise<void> => {
        held.left -= 1;
        held.woken = true;
        await (slow > 0 && timer(held.now + slow));
        held.woken = false;
        strike('yes\n');
    };
    const wakes = (): void => {
        if (held.left > 1 && !held.woken) {
            void comes();
        }
    };
    const kernel = {
        boot: {
            close: async () => {
                held.open -= 1;
                return await Promise.resolve({ value: undefined });
            },
            openFile: async (path: string) => {
                held.open += path === '/dev/tty' ? 1 : 0;
                return await Promise.resolve(path === '/dev/tty' ? { value: 9 } : { errno: 2 });
            },
            read: async () => {
                const line = held.queue.endsWith('\n') ? held.queue : '';
                held.queue = held.queue.slice(line.length);
                wakes();
                const bytes = await given(line);
                return line === '' ? { errno: 35 } : { value: bytes };
            },
        },
        clock: { now: () => held.now, timer },
        named: (errno: number) => (errno === 35 ? 'EAGAIN' : String(errno)),
        self: {
            typed: async () => {
                const line = await next();
                wakes();
                return { value: await given(line) };
            },
        },
    };
    const door = async () =>
        await Promise.resolve({
            tcflush: async () => {
                const full = held.queue !== '';
                held.queue = '';
                if (system === 'linux' || !full) {
                    wakes();
                }
                return await Promise.resolve({ value: undefined });
            },
        });
    return { door, held, kernel, strike };
}

// value: a system that refuses, by a number that means more than nothing yet.
const refuses = async () => await Promise.resolve({ errno: 6 });

describe('ahead', () => {
    test.each([
        [0, 'linux', 0, 0],
        [1, 'linux', 0, 0],
        [2, 'linux', 0, 0],
        [7, 'linux', 0, 0],
        [1, 'mac', 0, 0],
        [2, 'mac', 0, 0],
        [7, 'mac', 0, 0],
        [20, 'linux', 0, 0],
        [20, 'mac', 0, 0],
        [3, 'mac', 0, 1],
        [7, 'mac', 0, 1],
        [7, 'linux', 150, 0],
        [7, 'mac', 150, 0],
        [3, 'linux', 0, 250],
        [3, 'mac', 0, 250],
        [7, 'linux', 60, 150],
        [7, 'mac', 60, 150],
    ] as const)(
        '%d lines struck ahead at a terminal of %s, each %d ms behind the one before, are all let go by reads %d ms late, and the next one typed is heard whole',
        async (struck, system, slow, late) => {
            // Given - lines that come into the queue of the terminal as it is emptied
            const { door, held, kernel, strike } = terminal(struck, system, slow, late);
            const keys = await typing(kernel, door);

            // When - what was typed ahead is let go, then a person types
            await keys.dropped();
            strike('no');
            strike(' thanks\n');

            // Then - their line alone is read, its first letter with it
            const heard = await keys.line();
            expect(heard).toBe('no thanks');
            expect(held.left).toBeLessThan(2);
            expect(held.open).toBe(0);
        },
    );

    test('a line begun ahead is no part of the next one typed', async () => {
        // Given - the start of a line, which a terminal shows to no look
        const { door, held, kernel, strike } = terminal(0);
        held.queue = 'ye';
        const keys = await typing(kernel, door);

        // When - what was typed ahead is let go, then a person types
        await keys.dropped();
        strike('no\n');

        // Then - their line alone is read
        const heard = await keys.line();
        expect(heard).toBe('no');
    });

    test('an input that never ends is asked nothing, after a bounded wait', async () => {
        // Given - a program that types yes for ever
        const { door, held, kernel } = terminal(Number.POSITIVE_INFINITY);
        const timed = {
            ...kernel,
            clock: { ...kernel.clock, now: () => (held.now += 10) },
        };
        const keys = await typing(timed, door);

        // When - what was typed ahead is let go
        const refused = await keys.dropped().catch((error: unknown) => error);

        // Then - it ends by saying so
        expect(String(refused)).toBe('Error: what was typed ahead does not end');
    });

    test.each(['openFile', 'read'] as const)(
        'a terminal the system refuses to %s is asked nothing',
        async (verb) => {
            // Given - a terminal the system gives no look at
            const { door, held, kernel } = terminal(1);
            const keys = await typing(
                { ...kernel, boot: { ...kernel.boot, [verb]: refuses } },
                door,
            );

            // When - what was typed ahead is let go
            const refused = await keys.dropped().catch((error: unknown) => error);

            // Then - it ends by the word of the system, and leaves nothing open
            expect(String(refused)).toBe('Error: the system does not let go what was typed: 6');
            expect(held.open).toBe(0);
        },
    );
});
