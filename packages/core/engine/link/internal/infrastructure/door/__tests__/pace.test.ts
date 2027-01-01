import { once } from 'node:events';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { guarded } from '../guarded.ts';
import type { Brings } from '../guarded.ts';
import { guest } from '../guest.ts';
import { Pace } from '../pace.ts';
import { Held } from './support/held.ts';
import { library } from './support/library.ts';
import { busy, lasted, slowly } from './support/slowed.ts';
import { line, sshd } from './support/sshd.ts';

// value: a connection each piece of which takes as long to read as the proof says, in milliseconds; each wait it asks
// for is handed to `later`, when one is given.
function costly(
    ms: (size: number) => number,
    brings: Brings,
    later?: (then: () => void, ms: number) => void,
) {
    const read: number[] = [];
    const { client, protocol, stream } = library((_data, from, to) => {
        busy(ms(to - from));
        read.push(to - from);
    });
    guarded(client, stream, brings, later);
    return {
        comes: (size: number) => {
            protocol.parse(Buffer.alloc(size), 0, size);
        },
        read,
        stream,
    };
}

// value: how long the login of a guest takes, each read of it taking twenty-five milliseconds.
async function logged(brings: Brings): Promise<number> {
    return await lasted(async () => {
        const { fingerprint, on } = sshd(() => undefined);
        const { far, near } = await line();
        on(far);
        const login = { brings, fingerprint, user: 'admin' };
        const shell = await slowly(
            25,
            async () => await guest(background(), near, new Held().key, login),
        );
        shell.close();
    });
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

    test('what costs a door long to read is read piece by piece, its connection unread between two', async () => {
        // Given - a door whose library takes sixty milliseconds to read anything
        const { comes, read, stream } = costly(() => 60, 'door');
        await Bun.sleep(300);

        // When - eight kilobytes come at once
        let first: unknown;
        const took = await lasted(async () => {
            comes(8192);
            first = [read.length, stream.isPaused()];
            await once(stream, 'resume');
        });

        // Then - one piece was read, the next a hundred milliseconds later, then the connection is read again
        expect([first, read]).toStrictEqual([
            [1, true],
            [4096, 4096],
        ]);
        expect(took).toBeGreaterThan(215);
        expect(stream.isPaused()).toBe(false);
    });

    test.each<{ brings: Brings; count: number; ms: number; wait: number; what: string }>([
        { brings: 'door', count: 1, ms: 60, wait: 100, what: 'one door has a tenth of the time' },
        { brings: 'door', count: 5, ms: 40, wait: 440, what: 'all doors have a quarter' },
        { brings: 'command', count: 1, ms: 60, wait: 20, what: 'one command has half' },
        { brings: 'command', count: 5, ms: 40, wait: 40, what: 'all commands have three quarters' },
    ])('past a burst, $what', async ({ brings, count, ms, wait }) => {
        // Given - connections that take that long to read anything, one of the other kind, and nothing owed by any
        const asked: number[] = [];
        const noted = (_then: () => void, after: number): void => {
            asked.push(after);
        };
        const all = Array.from({ length: count }, () => costly(() => ms, brings, noted));
        const other = costly(() => 5, brings === 'door' ? 'command' : 'door');
        await Bun.sleep(700);

        // When - something comes on each, one after the other
        for (const { comes } of all) {
            comes(1);
        }
        other.comes(1);

        // Then - the last waits for what buys its time, and the other kind waits for nothing
        expect(asked.at(-1)).toBeWithin(wait - 1, wait * 1.15 + 5);
        expect([all.at(-1)?.stream.isPaused(), other.stream.isPaused()]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('a turn of reading takes about ten milliseconds, whatever each byte costs', async () => {
        // Given - a connection each kilobyte of which takes two milliseconds to read
        const { comes, read } = costly((size) => size / 512, 'command');
        await Bun.sleep(300);

        // When - sixteen kilobytes come at once
        comes(16_384);

        // Then - after a small first piece, the next is as long as ten milliseconds allow
        expect(read[0]).toBe(4096);
        expect(read[1]).toBeWithin(4400, 5121);
    });

    test('a later piece that is refused ends the connection with why, and never this program', async () => {
        // Given - a door that says what it may not in the second piece of what comes
        let pieces = 0;
        const { client, protocol, stream } = library(() => {
            pieces += 1;
            if (pieces === 2) {
                throw new Error('said what it may not');
            }
            busy(60);
        });
        guarded(client, stream, 'door');
        const ending = Promise.withResolvers<Error>();
        stream.on('error', ending.resolve);

        // When - both pieces come at once, the second read after a wait
        protocol.parse(Buffer.alloc(8192), 0, 8192);
        const { message } = await ending.promise;

        // Then - the connection ended with why
        expect([message, stream.destroyed]).toStrictEqual(['said what it may not', true]);
    });

    test('a guest dialed for its door has the share of a door before its socket is asked for', async () => {
        // Given - a guest each read of which takes twenty-five milliseconds

        // When - it is dialed as a command, then as a door
        const command = await logged('command');
        const door = await logged('door');

        // Then - the door was left unread far longer, though nobody asked for its socket
        expect(door).toBeGreaterThan(command * 2);
    });
});
