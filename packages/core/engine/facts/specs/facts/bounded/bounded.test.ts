import { background } from '../../../../../kernel/confirmation/context.ts';
import { admitting } from '../../../../device/contract/presented.ts';
import { settled } from '../../../__tests__/facts/clock.ts';
import { Cupboard } from '../../../__tests__/facts/cupboard.ts';
import { Desk, slow } from '../../../__tests__/facts/desk.ts';

const minute = 60_000;
const hour = 60 * minute;

// value: a red cup read whole once, and when.
async function shelf() {
    const desk = new Desk();
    const cupboard = new Cupboard(desk);
    const [, first] = await cupboard.dated('red');
    return { cupboard, desk, first };
}

// value: whether what was asked has answered yet.
function answered(asked: Promise<unknown>): () => boolean {
    let ended = false;
    void (async () => {
        await asked;
        ended = true;
    })();
    return () => ended;
}

describe('bounded', () => {
    test('a word nobody asked for three days is not said again: whoever asks waits for the read', async () => {
        // Given - a cup read whole, then cracked, and three days with nobody asking
        const { cupboard, desk } = await shelf();
        cupboard.truth.set('red', 'cracked');
        desk.clock.at += 72 * hour;
        cupboard.held = true;

        // When - it is asked, and its read takes its time
        const asked = cupboard.dated('red');
        const ended = answered(asked);
        await settled();
        const before = ended();
        await cupboard.release();

        // Then - nothing was said before the read ended, then the truth, dated by that read
        const said = await asked;
        expect([before, said]).toStrictEqual([false, ['cracked', desk.clock.at]]);
    });

    test('a read a night of sleep cut in two is made again, and the evening is not said in the morning', async () => {
        // Given - a cup whose read again began in the evening, before eight hours of sleep
        const { cupboard, desk } = await shelf();
        await desk.clock.pass(2 * minute);
        cupboard.held = true;
        await cupboard.word('red');
        desk.clock.at += 8 * hour;
        cupboard.truth.set('red', 'cracked');

        // When - it is asked in the morning, and the read of the evening ends
        const asked = cupboard.dated('red');
        cupboard.held = false;
        await cupboard.release();

        // Then - it was read once more, in the morning
        const said = await asked;
        expect([said, cupboard.reads]).toStrictEqual([['cracked', desk.clock.at], 3]);
    });

    test('a read that fails for ever keeps its word twelve minutes, then says since when it was not read', async () => {
        // Given - a cup read whole once, then no read that works
        const { cupboard, desk, first } = await shelf();
        cupboard.failure = slow.of('it');

        // When - it is asked every minute for half an hour, then after five days
        const said: string[] = [];
        for (let at = 1; at <= 30; at += 1) {
            await desk.clock.pass(minute);
            said.push(await cupboard.word('red'));
        }
        desk.clock.at += 120 * hour;
        const later = await cupboard.dated('red');

        // Then - it said its word, then one other thing for ever, and that since the read that worked
        const unread = 'desk.slow: it, not read since';
        expect(said.lastIndexOf('whole')).toBe(11);
        expect([...new Set(said)]).toStrictEqual(['whole', unread]);
        expect(later).toStrictEqual([unread, first]);
    });

    test('a read that never ends is waited for a bounded time, then said unread', async () => {
        // Given - a cup read once, a day ago, whose read hangs
        const { cupboard, desk, first } = await shelf();
        desk.clock.at += 24 * hour;
        cupboard.held = true;

        // When - it is asked, and time passes
        const asked = cupboard.dated('red');
        const ended = answered(asked);
        await desk.clock.pass(24_000);
        const before = ended();
        await desk.clock.pass(1000);

        // Then - it says so within twenty-five seconds, less than a call is given
        const [said, since] = await asked;
        expect(before).toBe(false);
        expect(said).toBe('desk.slow: it was not read within 25 seconds, not read since');
        expect(since).toBe(first);
        await cupboard.release();
    });

    test('one read that fails changes nothing that is said', async () => {
        // Given - a cup read every five minutes, as the needs are, one read of which fails
        const { cupboard, desk } = await shelf();
        const said: string[] = [];
        for (const failure of [undefined, slow.of('it'), undefined, undefined]) {
            cupboard.failure = failure;
            await desk.clock.pass(5 * minute);
            said.push(await cupboard.word('red'));
            await settled();
        }

        // Then - it said one thing all along
        expect(said).toStrictEqual(['whole', 'whole', 'whole', 'whole']);
    });

    test('another device is never handed a kept word', async () => {
        // Given - a cup read whole here, then cracked, and a device of the owner
        const { cupboard, desk } = await shelf();
        cupboard.truth.set('red', 'cracked');
        const far = admitting(background(), {
            channels: [],
            fingerprint: 'SHA256:a',
            name: 'laptop',
            paired: '2026-01-01T00:00:00Z',
        });

        // When - the device asks, then this Mac
        const there = await cupboard.dated('red', far);
        const here = await cupboard.dated('red');

        // Then - the device had a read of its own, which the table did not keep
        expect([there, here]).toStrictEqual([
            ['cracked', desk.clock.at],
            ['whole', desk.clock.at],
        ]);
        expect(cupboard.reads).toBe(2);
    });
});
