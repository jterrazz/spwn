import { ends, other, ours, rooms, terminal } from '../../../__tests__/typed/terminal.ts';
import type { Struck } from '../../../__tests__/typed/terminal.ts';
import { typing } from '../../../internal/application/typing.ts';

// value: 20 KB of lines of an answer, a whole number of which fills the queue of a terminal.
const pasted = 'laptop\n'.repeat(2860);

// value: a system that refuses, by a number that means more than nothing yet.
const refuses = async () => await Promise.resolve({ errno: 6 });

// value: what a question there hears of a line typed once it shows, what it leaves to come and open, and after how long
// it shows.
async function asked(struck: Struck) {
    const { door, kernel, left, now, open, programs, strike } = terminal(struck);
    const keys = await typing(kernel, door, programs);
    await keys.dropped();
    const shown = now();
    strike('no thanks\n');
    const heard = await keys.line();
    return [{ heard, left: left(), open: open() }, shown] as const;
}

// value: that line heard whole, and nothing left.
const whole = { heard: 'no thanks', left: '', open: 0 };

// value: why nothing is asked there, what is left open, and after how long, the system refusing one act or none.
async function refused(struck: Struck, act = '') {
    const { door, kernel, now, open, programs } = terminal(struck);
    const keys = await typing(
        { ...kernel, boot: { ...kernel.boot, [act]: refuses } },
        async () => ({ ...(await door()), [act]: refuses }),
        programs,
    );
    const why = await keys.dropped().catch(String);
    return [{ open: open(), why }, now()] as const;
}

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
        [7, 'linux', 250, 0],
        [7, 'mac', 250, 0],
        [3, 'linux', 0, 250],
        [3, 'mac', 0, 250],
        [7, 'linux', 60, 150],
        [7, 'mac', 60, 150],
    ] as const)(
        '%d lines struck ahead at a terminal of %s, each %d ms behind the one before, are all let go by reads %d ms late, and the next one typed is heard whole',
        async (lines, system, slow, late) => {
            // Given - lines that come into the queue of the terminal as it is emptied
            const ahead = 'yes\n'.repeat(lines);

            // When - what was typed ahead is let go, then a person types
            const [told] = await asked({ ahead, late, slow, system });

            // Then - their line alone is read, its first letter with it
            expect(told).toStrictEqual(whole);
        },
    );

    test('a terminal nothing was struck ahead at is asked at once', async () => {
        // Given - nothing struck ahead
        // When - what was typed ahead is let go, then a person types
        const [told, shown] = await asked({});

        // Then - the question shows before they wonder, and their line is heard
        expect(told).toStrictEqual(whole);
        expect(shown).toBeLessThan(300);
    });

    test.each([
        [0, 'linux', 'it', ours.linux],
        [0, 'linux', 'another one', other],
        [0, 'linux', 'none', ''],
        [1, 'linux', 'it', ours.linux],
        [8, 'linux', 'it', ours.linux],
        [40, 'linux', 'it', ours.linux],
        [0, 'mac', 'it', ours.mac],
        [0, 'mac', 'another one', other],
        [0, 'mac', 'none', ''],
        [1, 'mac', 'it', ours.mac],
        [8, 'mac', 'it', ours.mac],
        [40, 'mac', 'it', ours.mac],
    ] as const)(
        '20 KB of answers struck ahead, after %d Control-D, at a terminal of %s are let go within a second when %s controls the process',
        async (keys, system, _who, controls) => {
            // Given - more than the terminal holds at once
            const ahead = `${ends.repeat(keys)}${pasted}`;

            // When - what was typed ahead is let go, then a person types
            const [told, shown] = await asked({ ahead, controls, room: rooms[system], system });

            // Then - no answer struck ahead is heard, and the question is not long to show
            expect(told).toStrictEqual(whole);
            expect(shown).toBeLessThan(1000);
        },
    );

    test('a Control-D held ahead ends no question', async () => {
        // Given - more of them than an ended input answers before it is taken for one, 30 ms apart
        const ahead = ends.repeat(25);

        // When - what was typed ahead is let go, then a person types
        const [told] = await asked({ ahead, room: 1, slow: 30 });

        // Then - their line is heard
        expect(told).toStrictEqual(whole);
    });

    test.each(['linux', 'mac'] as const)(
        'answers struck behind a line twice as long as the queue of a terminal of %s are let go',
        async (system) => {
            // Given - that line, which fills the queue again once it was let go, and shows to no look before its end
            const room = rooms[system];
            const ahead = `${'x'.repeat(2 * room)}\n${pasted}`;

            // When - what was typed ahead is let go, then a person types
            const [told] = await asked({ ahead, room, system });

            // Then - their line alone is read
            expect(told).toStrictEqual(whole);
        },
    );

    test('a line begun just before the question is no part of the next one typed', async () => {
        // Given - the start of a line, half of it struck 150 ms after the other
        const ahead = 'yes!';

        // When - what was typed ahead is let go, then a person types
        const [told] = await asked({ ahead, room: 2, slow: 150 });

        // Then - their line alone is read
        expect(told).toStrictEqual(whole);
    });

    test.each([
        ['by the name every process has for its own', { input: '/dev/tty' }],
        ['by no other name, its account having no right to its own', { shut: true }],
    ])('a terminal opened %s is asked too', async (_name, struck) => {
        // Given - answers struck ahead there
        const ahead = pasted;

        // When - what was typed ahead is let go, then a person types
        const [told] = await asked({ ...struck, ahead, room: rooms.linux });

        // Then - their line alone is read
        expect(told).toStrictEqual(whole);
    });

    test.each([
        [
            'its account has no right to, another one controlling the process,',
            { controls: other, shut: true },
            'the system does not let go what was typed: EACCES',
        ],
        [
            'the system names nowhere',
            { input: 'nowhere' },
            'the system names no terminal its input is',
        ],
    ])('a terminal %s is asked nothing', async (_name, struck, word) => {
        // Given - a terminal that cannot be looked at
        // When - what was typed ahead is let go
        const [told] = await refused(struck);

        // Then - it ends by saying why, and leaves nothing open
        expect(told).toStrictEqual({ open: 0, why: `Error: ${word}` });
    });

    test('an input that never ends is asked nothing, after three seconds', async () => {
        // Given - a program that types yes for ever
        const ahead = 'yes\n'.repeat(100_000);

        // When - what was typed ahead is let go
        const [told, after] = await refused({ ahead, cost: 25 });

        // Then - it ends by saying so
        expect(told).toStrictEqual({ open: 0, why: 'Error: what was typed ahead does not end' });
        expect(after).toBeGreaterThanOrEqual(3000);
        expect(after).toBeLessThan(3100);
    });

    test('an input that has ended is asked nothing, at once', async () => {
        // Given - a terminal whose window was closed
        // When - what was typed ahead is let go
        const [told, after] = await refused({ ended: true });

        // Then - it ends by saying so
        expect(told).toStrictEqual({ open: 0, why: 'Error: the input has ended' });
        expect(after).toBeLessThan(100);
    });

    test.each(['fstat', 'openFile', 'read', 'tcflush'])(
        'a terminal the system refuses to %s is asked nothing',
        async (act) => {
            // Given - an answer struck ahead there
            const ahead = 'yes\n';

            // When - what was typed ahead is let go
            const [told] = await refused({ ahead }, act);

            // Then - it ends by the word of the system, and leaves nothing open
            const why = 'Error: the system does not let go what was typed: 6';
            expect(told).toStrictEqual({ open: 0, why });
        },
    );
});
