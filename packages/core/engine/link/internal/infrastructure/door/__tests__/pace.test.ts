import { background } from '../../../../../../kernel/confirmation/context.ts';
import { guarded, time } from '../guarded.ts';
import type { Known, Time } from '../guarded.ts';
import { guest } from '../guest.ts';
import { Pace } from '../pace.ts';
import { Held } from './support/held.ts';
import { library } from './support/library.ts';
import { line, sshd } from './support/sshd.ts';

// value: a time turned by hand: `passes` moves it, `asked` holds each wait asked of it, and `over` ends the one due first.
type Turned = {
    readonly asked: readonly number[];
    readonly given: Time;
    readonly over: () => void;
    readonly passes: (ms: number) => void;
};

function byHand(): Turned {
    let at = 0;
    const asked: number[] = [];
    const ends: { act: () => void; due: number }[] = [];
    const later = (then: () => void, ms: number): void => {
        asked.push(ms);
        ends.push({ act: then, due: at + ms });
        ends.sort((one, other) => one.due - other.due);
    };
    return {
        asked,
        given: time(() => at, later),
        over: () => {
            const first = ends.shift();
            at = Math.max(at, first?.due ?? at);
            first?.act();
        },
        passes: (ms) => {
            at += ms;
        },
    };
}

// value: a connection each piece of which takes as long to read as the proof says, in milliseconds of that time.
function costly({ given, passes }: Turned, ms: (size: number) => number, known: Known) {
    const read: number[] = [];
    const { client, protocol, stream } = library((_data, from, to) => {
        passes(ms(to - from));
        read.push(to - from);
    });
    guarded(client, stream, { ...known, time: given });
    return {
        comes: (size: number) => {
            protocol.parse(Buffer.alloc(size), 0, size);
        },
        read,
        stream,
    };
}

// value: a door given no time, whose first piece takes a tenth of a second of this computer's, and how long after it the
// second was read.
function busy() {
    const { promise: waited, resolve } = Promise.withResolvers<number>();
    let ended: number | undefined;
    const { client, protocol, stream } = library(() => {
        const began = performance.now();
        if (ended !== undefined) {
            resolve(began - ended);
            return;
        }
        ended = began;
        while (ended - began < 100) {
            ended = performance.now();
        }
    });
    guarded(client, stream, { brings: 'door' });
    return { protocol, waited };
}

// value: the waits the login of a guest asks for, to the millisecond, each read of it taking that long of a time all
// doors already spent a minute of, its own host key when the guest is named beside it.
async function logged(brings: 'command' | 'door', each: number, who?: string): Promise<number[]> {
    let at = 0;
    const asked: number[] = [];
    const now = (): number => {
        at += each;
        return at;
    };
    const given = time(now, (then, ms) => {
        asked.push(ms);
        queueMicrotask(then);
    });
    const { fingerprint, on } = sshd(() => undefined);
    given.all.door.spent(at, 60_000, who === undefined ? who : fingerprint);
    const { far, near } = await line();
    on(far);
    const login = { brings, fingerprint, time: given, user: 'admin', who };
    const shell = await guest(background(), near, new Held().key, login);
    shell.close();
    return asked.map(Math.round);
}

describe('pace', () => {
    test('what was spent is owed back at its share, past a burst, and no wait is longer than a second', () => {
        // Given - a tenth of the time, fifty milliseconds of it at once
        const pace = new Pace(1 / 10, 50);

        // When - reading takes 50 ms, then 10 more at once, then 1 ms after a second, then a whole minute, then 1 ms a second later
        const waits = [
            pace.spent(1000, 50),
            pace.spent(1000, 10),
            pace.spent(2000, 1),
            pace.spent(2000, 60_000),
            pace.spent(3000, 1),
        ];

        // Then - the burst is free, what is past it costs ten times itself, and a second pays back even the minute
        expect(waits).toStrictEqual([0, 100, 0, 1000, 10]);
    });

    test('what costs a door long to read is read piece by piece, its connection unread between two', () => {
        // Given - a door whose library takes sixty milliseconds to read anything
        const turned = byHand();
        const { comes, read, stream } = costly(turned, () => 60, { brings: 'door' });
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

    test.each<{ brings: 'command' | 'door'; count: number; waits: number[]; what: string }>([
        { brings: 'door', count: 1, waits: [100, 20], what: 'one door has a tenth of the time' },
        { brings: 'door', count: 2, waits: [220, 20], what: 'all doors have a quarter' },
        { brings: 'command', count: 1, waits: [20, 100], what: 'one command has half' },
        { brings: 'command', count: 5, waits: [93, 100], what: 'all commands have three quarters' },
    ])('past the hundredth each has to itself, $what', ({ brings, count, waits }) => {
        // Given - connections to as many guests that take sixty milliseconds to read anything, and one of the other kind
        const turned = byHand();
        const all = Array.from({ length: count }, (_none, at) =>
            costly(turned, () => 60, { brings, who: `guest ${String(at)}` }),
        );
        const kind = brings === 'door' ? 'command' : 'door';
        const other = costly(turned, () => 60, { brings: kind, who: 'another guest' });

        // When - something comes on each, one after the other
        for (const { comes } of [...all, other]) {
            comes(1);
        }

        // Then - the last waits for what buys its time, and the other kind for its own time alone
        expect(turned.asked.map(Math.round).slice(-2)).toStrictEqual(waits);
    });

    test('a guest under a hundredth of the time waits for no other, and dialed again it finds what it spent', () => {
        // Given - the time of all doors spent by one guest, and three connections that take forty milliseconds to read
        const turned = byHand();
        costly(turned, () => 1000, { brings: 'door', who: 'greedy' }).comes(1);
        const dials = ['honest', 'dials again', 'dials again', undefined].map((who) =>
            costly(turned, () => 40, { brings: 'door', who }),
        );

        // When - something comes on each, one after the other
        const waiting = dials.map(({ comes, stream }) => {
            comes(1);
            return stream.isPaused();
        });

        // Then - each guest is read at once the first time, the second dial of one waits, as one not known does
        expect(waiting).toStrictEqual([false, false, true, true]);
    });

    test('beside four guests that take all they can, an honest one has its program written in seconds', () => {
        // Given - four doors with more to read than is ever bought, ten milliseconds a piece, for a while already
        const turned = byHand();
        const { given, over } = turned;
        const greedy = ['one', 'two', 'three', 'four'].map((who) =>
            costly(turned, () => 10, { brings: 'door', who }),
        );
        for (const { comes } of greedy) {
            comes(8 * 1024 * 1024);
        }
        for (let turns = 0; turns < 400; turns += 1) {
            over();
        }
        const began = given.now();

        // When - an honest one is dialed twice, sixty milliseconds of login each, its program written between the two
        let ms = 6;
        const reads = (count: number): void => {
            const { comes, stream } = costly(turned, () => ms, { brings: 'door', who: 'honest' });
            for (let read = 0; read < count; read += 1) {
                ms = read < 10 ? 6 : 0.05;
                comes(1);
                do {
                    over();
                } while (stream.isPaused());
            }
        };
        reads(310);
        reads(10);

        // Then - it stands open within twenty seconds, where a second for each answer would be over five minutes
        expect(given.now() - began).toBeLessThan(20_000);
    });

    test('with no time given, a wait is counted by the real clock and really waited', async () => {
        // Given - a door whose library is busy for a tenth of a second with its first piece
        const { protocol, waited } = busy();

        // When - two pieces come at once
        protocol.parse(Buffer.alloc(8192), 0, 8192);

        // Then - the second is read once the first is paid for, half a second later
        await expect(waited).resolves.toBeGreaterThan(490);
    });

    test('with no time given, a connection waits for what another one spent', () => {
        // Given - a door whose library was busy for a tenth of a second, and another that costs nothing
        busy().protocol.parse(Buffer.alloc(1), 0, 1);
        const { client, protocol, stream } = library();
        guarded(client, stream, { brings: 'door' });

        // When - something comes on the other
        protocol.parse(Buffer.alloc(1), 0, 1);

        // Then - it is left unread, both being paid in the one time of this program
        expect(stream.isPaused()).toBe(true);
    });

    test('however little reading costs, sixty-four kilobytes are read at once at most', () => {
        // Given - a connection that costs nothing to read
        const { comes, read } = costly(byHand(), () => 0, {});

        // When - a hundred and thirty-two kilobytes come at once
        comes(132 * 1024);

        // Then - after the small first piece, none is longer than that
        expect(read).toStrictEqual([4 * 1024, 64 * 1024, 64 * 1024]);
    });

    test('a turn of reading takes about ten milliseconds, whatever each byte costs', () => {
        // Given - a connection each kilobyte of which takes two milliseconds to read
        const { comes, read } = costly(byHand(), (size) => size / 512, {});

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
        guarded(client, stream, { brings: 'door', time: given });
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
        const [command] = await logged('command', 60);
        const [door] = await logged('door', 60);

        // Then - the door waits for what all doors spent, though nobody asked for its socket
        expect([command, door]).toStrictEqual([20, 1000]);
    });

    test('a guest is dialed by its name, so its login waits for no other while it costs little', async () => {
        // Given - a guest each read of which takes a tenth of a millisecond, and all doors together in debt

        // When - it is dialed as a door
        const waits = await logged('door', 0.1);

        // Then - its login was never left unread
        expect(waits).toStrictEqual([]);
    });

    test('two machines that share a host key share no time', async () => {
        // Given - a machine whose host key is that of another, which spent all the time there is

        // When - it is dialed as a door, by its own name
        const waits = await logged('door', 0.1, 'made from the same image');

        // Then - its login was never left unread
        expect(waits).toStrictEqual([]);
    });
});
