import { once } from 'node:events';
import { Duplex } from 'node:stream';
import { Client } from 'ssh2';
import type { Protocol, Ran } from 'ssh2';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { guarded } from '../guarded.ts';
import { guest } from '../guest.ts';
import type { Shell } from '../guest.ts';
import { Held, refusal } from './support/held.ts';
import { library } from './support/library.ts';
import { line, sshd } from './support/sshd.ts';

const socket = { socketPath: '/home/admin/door/engine.sock' };
const window = 2 ** 21;
const packet = 32_768;
const one = Buffer.alloc(1);
const ended = 'the connection was ended, since the other side';

// value: a guest whose sshd does with a command and with the socket of its door what the proof says, and the opening
// of each.
async function against(
    ran: (channel: Ran, command: string, protocol: Protocol) => void,
    bound?: (protocol: Protocol) => void,
): Promise<Shell> {
    const { fingerprint, on } = sshd(ran, bound);
    const { far, near } = await line();
    on(far);
    return await guest(background(), near, new Held().key, { fingerprint, user: 'admin' });
}

// value: an sshd that opens one connection to its door, and does the rest once this side took it.
function forging(
    then: (protocol: Protocol, theirs: number) => void,
    size = packet,
): (protocol: Protocol) => void {
    return (protocol) => {
        const { _handlers: own } = protocol;
        own.CHANNEL_OPEN_CONFIRMATION = (_on, { sender }) => {
            then(protocol, sender);
        };
        protocol.openssh_forwardedStreamLocal(1000, window, size, socket);
    };
}

// value: a connection whose every read takes that long, and when each was done.
function costly(ms: number) {
    const read: { readonly at: number; readonly from: number; readonly to: number }[] = [];
    const { client, protocol, stream } = library((_data, from, to) => {
        Bun.sleepSync(ms);
        read.push({ at: performance.now(), from, to });
    });
    const guard = guarded(client, stream);
    stream.resume();
    return {
        comes: (size: number) => {
            protocol.parse(Buffer.alloc(size), 0, size);
        },
        guard,
        read,
        stream,
    };
}

describe('guarded', () => {
    test.each<[string, (protocol: Protocol) => void, string]>([
        ['packets of no byte', forging(() => undefined, 0), 'asked for packets of 0 bytes'],
        ['packets of one byte', forging(() => undefined, 1), 'asked for packets of 1 bytes'],
        [
            'errors after the end',
            forging((protocol, theirs) => {
                protocol.channelEOF(theirs);
                protocol.channelExtData(theirs, one, 1);
            }),
            'sent data after it said it had ended',
        ],
        [
            'data after the end',
            forging((protocol, theirs) => {
                protocol.channelEOF(theirs);
                protocol.channelData(theirs, one);
            }),
            'sent data after it said it had ended',
        ],
        [
            'errors on a socket, which has none',
            forging((protocol, theirs) => {
                protocol.channelExtData(theirs, one, 1);
            }),
            'sent errors nobody asked for',
        ],
        [
            'more than the window',
            forging((protocol, theirs) => {
                for (let sent = 0; sent <= window * 4; sent += packet) {
                    protocol.channelData(theirs, Buffer.alloc(packet));
                }
            }),
            'sent more than it was allowed',
        ],
        [
            'data for no connection',
            (protocol) => {
                protocol.channelData(9, one);
            },
            'sent data on a channel that is not open',
        ],
    ])('a door whose guest sends %s is ended, and says so', async (_what, bound, why) => {
        // Given - a guest whose administrator changed its sshd, and a program of this Mac that reads nothing
        const shell = await against(() => undefined, bound);

        // When - its door is opened
        await shell.inward(background(), socket.socketPath, () => undefined);
        const gone = await shell.gone;

        // Then - the connection is over with why
        expect(gone?.message).toBe(`${ended} ${why}`);
    });

    test.each<[string, (channel: Ran, command: string, protocol: Protocol) => void, string]>([
        [
            'errors after its end',
            ({ outgoing }, _command, protocol) => {
                protocol.channelEOF(outgoing.id);
                protocol.channelExtData(outgoing.id, one, 1);
            },
            'sent data after it said it had ended',
        ],
        [
            'errors of a kind that does not exist',
            ({ outgoing }, _command, protocol) => {
                protocol.channelExtData(outgoing.id, one, 2);
            },
            'sent errors nobody asked for',
        ],
    ])('a command whose guest sends %s is refused, and says so', async (_what, ran, why) => {
        // Given - the same guest
        const shell = await against(ran);

        // When - a command is run in it
        const said = await refusal(shell.run(background(), ['true'], new Uint8Array(), 1024));

        // Then - the command says why it has no answer
        expect(said).toBe(`${ended} ${why}`);
    });

    test('a command whose guest takes packets of no byte is refused before its input is sent', async () => {
        // Given - a guest that, after one command, opens each session with packets of no byte
        const shell = await against((channel, _command, protocol) => {
            const confirm = protocol.channelOpenConfirm.bind(protocol);
            protocol.channelOpenConfirm = (to, from, size) => {
                confirm(to, from, size, 0);
            };
            channel.exit(0);
            channel.end();
        });
        await shell.run(background(), ['true'], new Uint8Array(), 1024);

        // When - a command with an input is run in it
        const said = await refusal(shell.run(background(), ['cat'], new Uint8Array(9), 1024));

        // Then - it says why
        expect(said).toBe(`${ended} asked for packets of 0 bytes`);
    });

    test('a guest holds so many connections at once, and the next are refused with nothing ended', async () => {
        // Given - a guest that opens seventy connections to its door and closes none
        const told = Promise.withResolvers<number>();
        let refused = 0;
        const shell = await against(
            () => undefined,
            (protocol) => {
                const { _handlers: own } = protocol;
                own.CHANNEL_OPEN_CONFIRMATION = () => undefined;
                own.CHANNEL_OPEN_FAILURE = () => {
                    refused += 1;
                    if (refused === 6) {
                        told.resolve(refused);
                    }
                };
                for (let opened = 0; opened < 70; opened += 1) {
                    protocol.openssh_forwardedStreamLocal(opened, window, packet, socket);
                }
            },
        );

        // When - its door is opened
        let taken = 0;
        await shell.inward(background(), socket.socketPath, () => {
            taken += 1;
        });
        await told.promise;
        const gone = await Promise.race([shell.gone.then(() => 'gone'), Bun.sleep(20)]);

        // Then - sixty-four came, and the connection stands
        expect([taken, refused, gone]).toStrictEqual([64, 6, undefined]);
        shell.close();
    });

    test('a great output comes whole through the guard', async () => {
        // Given - a guest whose command prints sixteen megabytes, each byte by its place
        const printed = Buffer.alloc(
            16 * 1024 * 1024,
            Buffer.from(Array.from({ length: 251 }, (_none, at) => at)),
        );
        const shell = await against((channel) => {
            channel.write(printed);
            channel.exit(0);
            channel.end();
        });

        // When - it is run
        const { exit, output } = await shell.run(
            background(),
            ['cat', 'film'],
            new Uint8Array(),
            printed.length,
        );

        // Then - every byte came, in its place
        expect(exit).toBe(0);
        expect(Buffer.compare(output, printed)).toBe(0);
        shell.close();
    });

    test('what costs a door long to read is read piece by piece, in its order, each once a tenth of the time paid for it', async () => {
        // Given - a door whose library takes sixty milliseconds to read anything
        const { comes, guard, read, stream } = costly(60);
        guard.door();
        await once(stream, 'resume');

        // When - eight kilobytes come at once
        comes(8192);
        const first = [read.length, stream.isPaused()];
        await once(stream, 'resume');

        // Then - one piece was read, the next a hundred milliseconds later, then the connection is read again
        expect(first).toStrictEqual([1, true]);
        expect(read.map(({ from, to }) => [from, to])).toStrictEqual([
            [0, 4096],
            [4096, 8192],
        ]);
        expect((read[1]?.at ?? 0) - (read[0]?.at ?? 0)).toBeGreaterThan(150);
        expect(stream.isPaused()).toBe(false);
    });

    test('doors that each cost little wait once together they cost much, and a command does not', async () => {
        // Given - four doors that take forty milliseconds to read anything, and a command that takes five
        const doors = [costly(40), costly(40), costly(40), costly(40)];
        const command = costly(5);
        for (const { guard } of doors) {
            guard.door();
        }
        await once(command.stream, 'resume');

        // When - something comes on each, one after the other
        for (const { comes } of [...doors, command]) {
            comes(1);
        }

        // Then - the last door is left unread for now, the command is not
        expect([doors.at(-1)?.stream.isPaused(), command.stream.isPaused()]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('the keys a guest announces again and again are refused, and any other request goes on', () => {
        // Given - a library under its guard
        const { acted, client, handlers, protocol, stream } = library();
        guarded(client, stream);

        // When - keys are announced with and without a reply wanted, then a sign of life is asked
        handlers.GLOBAL_REQUEST(protocol, 'hostkeys-00@openssh.com', false, '');
        handlers.GLOBAL_REQUEST(protocol, 'hostkeys-00@openssh.com', true, '');
        handlers.GLOBAL_REQUEST(protocol, 'keepalive@openssh.com', true, '');

        // Then - the library acted on the last alone
        expect(acted).toStrictEqual(['refused', 'request keepalive@openssh.com true ']);
    });

    test('a guest that asks and reads no answer is ended once too much waits for it', async () => {
        // Given - a connection that holds more than sixty-four megabytes unsent
        const { client, protocol, stream } = library();
        guarded(client, stream);
        stream.write(Buffer.alloc(64 * 1024 * 1024 + 1));
        const ending = Promise.withResolvers<Error>();
        stream.on('error', ending.resolve);

        // When - more comes from it
        protocol.parse(one, 0, 1);
        const { message } = await ending.promise;

        // Then - it is over, with why
        expect(message).toBe(`${ended} read nothing of what it asked for`);
    });

    test('a library with other insides is no connection', () => {
        // Given - a client whose library changed
        const stream = new Duplex({ read: () => undefined });

        // When - it is guarded
        const guarding = (): unknown => guarded(new Client(), stream);

        // Then - it is refused
        expect(guarding).toThrow('the ssh library is not the one its guard was written for');
    });
});
