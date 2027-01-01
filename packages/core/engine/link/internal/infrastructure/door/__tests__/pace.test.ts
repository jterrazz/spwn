import { background } from '../../../../../../kernel/confirmation/context.ts';
import { guarded, time } from '../guarded.ts';
import type { Brings, Time } from '../guarded.ts';
import { guest } from '../guest.ts';
import { Pace } from '../pace.ts';
import { Held } from './support/held.ts';
import { library } from './support/library.ts';
import { line, sshd } from './support/sshd.ts';

// value: a time turned by hand: `passes` moves it, `asked` holds each wait asked of it, and `over` ends the oldest one.
type Turned = {
    readonly asked: readonly number[];
    readonly given: Time;
    readonly over: () => void;
    readonly passes: (ms: number) => void;
};

function byHand(): Turned {
    let at = 0;
    const asked: number[] = [];
    const ends: (() => void)[] = [];
    const later = (then: () => void, ms: number): void => {
        asked.push(ms);
        ends.push(() => {
            at += ms;
            then();
        });
    };
    return {
        asked,
        given: time(() => at, later),
        over: () => ends.shift()?.(),
        passes: (ms) => {
            at += ms;
        },
    };
}

// value: a connection each piece of which takes as long to read as the proof says, in milliseconds of that time.
function costly({ given, passes }: Turned, ms: (size: number) => number, brings: Brings) {
    const read: number[] = [];
    const { client, protocol, stream } = library((_data, from, to) => {
        passes(ms(to - from));
        read.push(to - from);
    });
    guarded(client, stream, brings, given);
    return {
        comes: (size: number) => {
            protocol.parse(Buffer.alloc(size), 0, size);
        },
        read,
        stream,
    };
}

// value: the first wait the login of a guest asks for, to the millisecond, each read of it taking sixty milliseconds of its time.
async function logged(brings: Brings): Promise<number | undefined> {
    let at = 0;
    const asked: number[] = [];
    const now = (): number => {
        at += 60;
        return at;
    };
    const given = time(now, (then, ms) => {
        asked.push(ms);
        queueMicrotask(then);
    });
    const { fingerprint, on } = sshd(() => undefined);
    const { far, near } = await line();
    on(far);
    const login = { brings, fingerprint, time: given, user: 'admin' };
    const shell = await guest(background(), near, new Held().key, login);
    shell.close();
    return asked.map(Math.round)[0];
}

describe('pace', () => {
    test('what was spent is owed back at its share, past a burst, and no wait is longer than a second', () => {
        // Given - a tenth of the time, fifty milliseconds of it at once
        const pace = new Pace(1 / 10, 50);

        // When - reading takes 50 ms, then 10 more at once, then 1 ms after a second, then a whole minute
        const waits = [
            pace.spent(1000, 50),
            pace.spent(1000, 10),
            pace.spent(2000, 1),
            pace.spent(2000, 60_000),
        ];

        // Then - the burst is free, what is past it costs ten times itself, and time pays it back
        expect(waits).toStrictEqual([0, 100, 0, 1000]);
    });

    test('what costs a door long to read is read piece by piece, its connection unread between two', () => {
        // Given - a door whose library takes sixty milliseconds to read anything
        const turned = byHand();
        const { comes, read, stream } = costly(turned, () => 60, 'door');
        const seen = (): unknown => [[...read], stream.isPaused()];

        // When - eight kilobytes come at once, then each wait asked for is over
        comes(8192);
        const first = seen();
        turned.over();
        const second = seen();
        turned.over();

        // Then - one piece was read, the next a hundred milliseconds later, and the connection once both were paid for
        expect([first, second, seen()]).toStrictEqual([
            [[4096], true],
            [[4096, 4096], true],
            [[4096, 4096], false],
        ]);
        expect(turned.asked.map(Math.round)).toStrictEqual([100, 540]);
    });

    test.each<{ brings: Brings; count: number; ms: number; wait: number; what: string }>([
        { brings: 'door', count: 1, ms: 60, wait: 100, what: 'one door has a tenth of the time' },
        { brings: 'door', count: 5, ms: 40, wait: 440, what: 'all doors have a quarter' },
        { brings: 'command', count: 1, ms: 60, wait: 20, what: 'one command has half' },
        { brings: 'command', count: 5, ms: 40, wait: 40, what: 'all commands have three quarters' },
    ])('past a burst, $what', ({ brings, count, ms, wait }) => {
        // Given - connections that take that long to read anything, one of the other kind, and nothing owed by any
        const turned = byHand();
        const all = Array.from({ length: count }, () => costly(turned, () => ms, brings));
        const other = costly(turned, () => 5, brings === 'door' ? 'command' : 'door');

        // When - something comes on each, one after the other
        for (const { comes } of all) {
            comes(1);
        }
        other.comes(1);

        // Then - the last waits for what buys its time, and the other kind waits for nothing
        expect(turned.asked.map(Math.round).at(-1)).toBe(wait);
        expect([all.at(-1)?.stream.isPaused(), other.stream.isPaused()]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('a turn of reading takes about ten milliseconds, whatever each byte costs', () => {
        // Given - a connection each kilobyte of which takes two milliseconds to read
        const { comes, read } = costly(byHand(), (size) => size / 512, 'command');

        // When - sixteen kilobytes come at once
        comes(16_384);

        // Then - after a small first piece, the next is as long as ten milliseconds allow
        expect(read[0]).toBe(4096);
        expect(read[1]).toBeWithin(4400, 5121);
    });

    test('a later piece that is refused ends the connection with why, and never this program', async () => {
        // Given - a door that says what it may not in the second piece of what comes
        const { given, over, passes } = byHand();
        let pieces = 0;
        const { client, protocol, stream } = library(() => {
            pieces += 1;
            if (pieces === 2) {
                throw new Error('said what it may not');
            }
            passes(60);
        });
        guarded(client, stream, 'door', given);
        const ending = Promise.withResolvers<Error>();
        stream.on('error', ending.resolve);

        // When - both pieces come at once, the second read after a wait
        protocol.parse(Buffer.alloc(8192), 0, 8192);
        over();
        const { message } = await ending.promise;

        // Then - the connection ended with why
        expect([message, stream.destroyed]).toStrictEqual(['said what it may not', true]);
    });

    test('a guest dialed for its door has the share of a door before its socket is asked for', async () => {
        // Given - a guest each read of which takes sixty milliseconds

        // When - it is dialed as a command, then as a door
        const command = await logged('command');
        const door = await logged('door');

        // Then - the door was left unread five times longer, though nobody asked for its socket
        expect([command, door]).toStrictEqual([20, 100]);
    });
});
