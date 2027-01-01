import { EventEmitter, getEventListeners } from 'node:events';
import { Client } from 'ssh2';

import { background, withCancel } from '../../../../../../kernel/confirmation/context.ts';
import { guest, Shell } from '../guest.ts';
import { CutError } from '../ran.ts';
import { Held, refusal } from './support/held.ts';
import { line, sshd } from './support/sshd.ts';

// value: a session of ssh2 as a shell runs one command on it, answered by hand: what it was written and handed at its
// end, whether it is full, and whether its command was killed.
class Channel extends EventEmitter {
    ended: Uint8Array | undefined;
    full = false;
    killed = false;
    readonly stderr = new EventEmitter();
    readonly written: Uint8Array[] = [];

    close(): void {
        this.emit('close');
    }

    end(data?: Uint8Array): void {
        this.ended = data;
    }

    signal(): void {
        this.killed = true;
    }

    write(data: Uint8Array): boolean {
        this.written.push(data);
        return !this.full;
    }
}

function over(channel: EventEmitter): Shell {
    const client = new Client();
    Reflect.set(
        client,
        'exec',
        (_line: string, done: (error: undefined, opened: EventEmitter) => void) => {
            done(undefined, channel);
        },
    );
    return new Shell(client);
}

async function* failing(): AsyncGenerator<Uint8Array> {
    yield await Promise.resolve(new Uint8Array(8));
    yield await Promise.resolve(new Uint8Array(8));
    throw new Error('the disk went');
}

async function turned(): Promise<void> {
    await new Promise<void>((resolve) => {
        setImmediate(resolve);
    });
}

describe('guest', () => {
    test('a command its guest never started is said in words of ours, the reason of the library kept beside', async () => {
        // Given - a connection that closes as a command is asked
        const client = new Client();
        const why = new Error('Unable to exec');
        Reflect.set(client, 'exec', (_line: string, done: (error: Error) => void) => {
            done(why);
        });

        // When - the command is asked
        const said = await new Shell(client)
            .run(background(), ['true'], new Uint8Array(), 1024)
            .catch((error: unknown) => error);

        // Then - it says that nothing started, and why it may be
        expect(said).toMatchObject({
            cause: why,
            message: 'it did not start the command: its connection closed, or its sshd refused it',
        });
    });

    test('a guest that hung up before a command refuses it, and holds nothing of what asked', async () => {
        // Given - a connection whose library throws as a command is asked, and one who may still give up
        const client = new Client();
        const why = new Error('Not connected');
        Reflect.set(client, 'exec', () => {
            throw why;
        });
        const [context, cut] = withCancel(background());

        // When - the command is asked, then given up
        const said = await new Shell(client)
            .run(context, ['true'], new Uint8Array(), 1024)
            .catch((error: unknown) => error);
        const held = getEventListeners(context.signal, 'abort').length;
        cut();

        // Then - it is said as any command that never started, and nothing waited for the end of its context
        expect(said).toMatchObject({
            cause: why,
            message: 'it did not start the command: its connection closed, or its sshd refused it',
        });
        expect(held).toBe(0);
    });

    test('every value of a byte a command prints is answered as it is, never read as text', async () => {
        // Given - a session that prints every value of a byte, cut in the middle of what would be a letter
        const channel = new Channel();
        const every = Uint8Array.from({ length: 512 }, (_, at) => at % 256);
        const running = over(channel).run(background(), ['cat', 'film'], new Uint8Array(), 1024);

        // When - the command ends
        channel.emit('data', Buffer.from(every.subarray(0, 195)));
        channel.emit('data', Buffer.from(every.subarray(195)));
        channel.emit('exit', 0);
        channel.close();

        // Then - the answer holds the same bytes
        const { output } = await running;
        expect(new Uint8Array(output)).toStrictEqual(every);
    });

    test('a command whose output passes the most, or whose session closes before its end, is refused', async () => {
        // Given - one that prints a byte too many, and one whose connection is cut after half of its answer
        const loud = new Channel();
        const cut = new Channel();
        const both = Promise.allSettled([
            over(loud).run(background(), ['cat', 'film'], new Uint8Array(), 4),
            over(cut).run(background(), ['cat', 'film'], new Uint8Array(), 4),
        ]);

        // When - each says what it says
        loud.emit('data', Buffer.from('12345'));
        cut.emit('data', Buffer.from('12'));
        cut.close();

        // Then - neither is answered as a command that ended, and the loud one is killed
        const told = await both;
        const said = told.map((one) =>
            one.status === 'rejected' ? String(one.reason) : 'answered',
        );
        expect([said, loud.killed]).toStrictEqual([
            [
                'Error: the command printed more than 4 bytes',
                'Error: the connection closed before the command said it ended',
            ],
            true,
        ]);
    });

    test('an input in parts is read only as the session takes it, and one that fails kills its command', async () => {
        // Given - a session that is full after each part, and an input that fails after its second one
        const channel = new Channel();
        channel.full = true;
        const refused = Promise.allSettled([
            over(channel).run(background(), ['cat'], failing(), 1024),
        ]);

        // When - it takes one part, then the other
        await turned();
        const held = channel.written.length;
        channel.emit('drain');
        await turned();
        const next = channel.written.length;
        channel.emit('drain');

        // Then - no part is read before the last is taken, and the failure is the command's, killed
        const [told] = await refused;
        expect([held, next, told, channel.killed]).toStrictEqual([
            1,
            2,
            { reason: new Error('the disk went'), status: 'rejected' },
            true,
        ]);
    });

    test('a command cut before it starts reaches no guest, and one cut as it opens is killed', async () => {
        // Given - a session, and one whose opening is when the cut comes
        const never = new Channel();
        const opening = new Channel();
        const cut = new AbortController();
        const client = new Client();
        let asked = 0;
        Reflect.set(client, 'exec', (_line: string, done: (e: undefined, c: Channel) => void) => {
            asked += 1;
            cut.abort();
            done(undefined, opening);
        });
        const context = { signal: cut.signal, values: new Map() };

        // When - each is asked for its command
        const told = [
            ...(await Promise.allSettled([
                new Shell(client).run(context, ['cat'], new Uint8Array(), 4),
            ])),
            ...(await Promise.allSettled([over(never).run(context, ['cat'], new Uint8Array(), 4)])),
        ];

        // Then - both are told as cut, one killed and the other never opened
        const why = told.map((one) =>
            one.status === 'rejected' ? String(one.reason) : 'answered',
        );
        const said = 'CutError: the command was cut by its context';
        expect([why, asked, opening.killed, never.ended]).toStrictEqual([
            [said, said],
            1,
            true,
            undefined,
        ]);
    });

    test('a command cut after it printed answers what it printed, and is killed', async () => {
        // Given - a command that started and printed
        const channel = new Channel();
        const [context, cut] = withCancel(background());
        const running = over(channel).run(context, ['make'], new Uint8Array(), 1024);
        channel.emit('data', Buffer.from('half'));
        channel.stderr.emit('data', Buffer.from('slow'));

        // When - it is cut
        cut();
        const why = await running.catch((error: unknown) => error);

        // Then - what it printed is in the cut, never an empty answer
        expect(why).toBeInstanceOf(CutError);
        expect(why).toMatchObject({ ran: { errors: 'slow', output: Buffer.from('half') } });
        expect(channel.killed).toBe(true);
    });

    // invariant: the growth of a machine's start: a program written into a machine reaches the channel as the very
    // bytes handed, a view of the same memory, never a copy of a hundred megabytes.
    test("a command's input reaches the guest's channel as the bytes it was handed, never copied", async () => {
        // Given - a shell over a session that keeps what it is handed, and an input inside a larger buffer
        const channel = new Channel();
        const whole = new Uint8Array(64);
        const input = whole.subarray(8, 40);

        // When - a command is run with that input
        const running = over(channel).run(background(), ['cat'], input, 1024);
        channel.emit('exit', 0);
        channel.close();
        const ran = await running;

        // Then - the session was handed the same memory, at the same place, of the same length
        expect([
            ran.exit,
            channel.ended?.buffer === whole.buffer,
            channel.ended?.byteOffset,
            channel.ended?.byteLength,
        ]).toStrictEqual([0, true, 8, 32]);
    });

    test('a guest that gives four gigabytes of room and reads nothing is sent four megabytes', async () => {
        // Given - a guest that gives all that room, then more, and reads nothing of what comes
        const { fingerprint, on } = sshd((channel, command, protocol) => {
            const confirm = protocol.channelOpenConfirm.bind(protocol);
            protocol.channelOpenConfirm = (to, from, _room, size) => {
                confirm(to, from, 2 ** 32 - 1, size);
            };
            if (command.includes('cat')) {
                protocol.channelWindowAdjust(channel.outgoing.id, 2 ** 31);
                return;
            }
            channel.exit(0);
            channel.end();
        });
        const { far, near } = await line();
        on(far);
        const login = { fingerprint, user: 'admin' };
        const shell = await guest(background(), near, new Held().key, login);
        await shell.run(background(), ['true'], new Uint8Array(), 1024);
        let sent = 0;
        async function* film(): AsyncGenerator<Uint8Array> {
            while (sent < 2 ** 26) {
                sent += 2 ** 18;
                yield await Promise.resolve(new Uint8Array(2 ** 18));
            }
        }

        // When - a command is handed sixty-four
        const running = refusal(shell.run(background(), ['cat'], film(), 1024));
        await Bun.sleep(200);
        const waiting = sent;
        shell.close();
        await running;

        // Then - it took what it may be believed to have room for, and the rest was never read
        expect(waiting).toBeWithin(2 ** 21, 2 ** 24);
    });
});
