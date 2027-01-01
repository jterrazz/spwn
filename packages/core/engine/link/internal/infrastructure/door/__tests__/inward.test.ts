import { EventEmitter } from 'node:events';
import { Duplex } from 'node:stream';
import { Client } from 'ssh2';

import { background, withCancel } from '../../../../../../kernel/confirmation/context.ts';
import { Shell } from '../guest.ts';
import { inwardOver } from '../inward.ts';
import type { Inward } from '../inward.ts';
import { outcome } from './support/held.ts';

const path = '/home/admin/door/engine.sock';
const bytes = (said: string): Uint8Array => new TextEncoder().encode(said);

// value: a channel the proof plays the guest of: what the guest was sent, and whether it still takes anything.
function channel(takes = true): { readonly sent: Buffer[]; readonly stream: Duplex } {
    const sent: Buffer[] = [];
    const stream = new Duplex({
        read: () => undefined,
        write: (chunk: Buffer, _encoding, done) => {
            sent.push(chunk);
            if (takes) {
                done();
            }
        },
    });
    return { sent, stream };
}

// value: a connection to a guest whose sshd answers the socket it is asked for as the proof says.
function guest(answer: (path: string, done: (error?: Error) => void) => void) {
    const client = new Client();
    Reflect.set(client, 'openssh_forwardInStreamLocal', answer);
    return {
        emit: (event: string, ...given: unknown[]) => {
            const emitter: unknown = client;
            if (emitter instanceof EventEmitter) {
                emitter.emit(event, ...given);
            }
        },
        shell: new Shell(client),
    };
}

describe('inward', () => {
    test('a connection made in the guest comes back, is read, answered, and ends', async () => {
        // Given - a guest that opened the socket it was asked for
        const asked: string[] = [];
        const { emit, shell } = guest((at, done) => {
            asked.push(at);
            done();
        });
        const taken = Promise.withResolvers<Inward>();
        await shell.inward(background(), path, taken.resolve);
        const { sent, stream } = channel();

        // When - a program of it connects, writes and ends
        emit(
            'unix connection',
            { socketPath: path },
            () => stream,
            () => undefined,
        );
        const connection = await taken.promise;
        stream.push('asked');
        const read = await connection.read();
        connection.write(bytes('answered'));
        stream.push(null);
        const after = await connection.read();

        // Then - its words are read, the answer reached it, and its end is none
        expect(asked).toStrictEqual([path]);
        expect(new TextDecoder().decode(read)).toBe('asked');
        expect(Buffer.concat(sent).toString()).toBe('answered');
        expect(after).toBeUndefined();
    });

    test('a connection of one socket never reaches what listens on another', async () => {
        // Given - a guest with two sockets, each listened to
        const other = '/home/admin/door/agent.sock';
        const { emit, shell } = guest((_at, done) => {
            done();
        });
        const taken: string[] = [];
        for (const at of [path, other]) {
            await shell.inward(background(), at, () => {
                taken.push(at);
            });
        }

        // When - a program connects to the second
        emit(
            'unix connection',
            { socketPath: other },
            () => channel().stream,
            () => undefined,
        );

        // Then - the second alone takes it
        expect(taken).toStrictEqual([other]);
    });

    test('a write smaller than what the channel holds back is waited for too', async () => {
        // Given - a guest that takes its bytes a moment later
        const held: (() => void)[] = [];
        const stream = new Duplex({
            read: () => undefined,
            write: (_chunk, _encoding, done) => {
                held.push(done);
            },
        });
        const connection = inwardOver(stream);

        // When - a few bytes are written, and taken later
        connection.write(bytes('few'));
        const drained = connection.drained();
        held[0]?.();

        // Then - the wait ends
        await expect(drained).resolves.toBeUndefined();
    });

    test('a socket the guest refuses is an error, and one it never answers ends with its caller', async () => {
        // Given - a guest that refuses, and another that says nothing
        const refusing = guest((_at, done) => {
            done(new Error(`Unable to bind to ${path}`));
        });
        const silent = guest(() => undefined);
        const [context, cancel] = withCancel(background());

        // When - each is asked, and the second given up
        const refused = await outcome(refusing.shell.inward(background(), path, () => undefined));
        const waiting = outcome(silent.shell.inward(context, path, () => undefined));
        cancel();
        const given = await waiting;

        // Then - both are errors
        expect(String(refused)).toContain('Unable to bind');
        expect(String(given)).toContain('let go before its socket opened');
    });

    test('a guest that reads nothing is cut once too much waits for it', async () => {
        // Given - a guest that takes none of what it is sent
        const { stream } = channel(false);
        const connection = inwardOver(stream);

        // When - more than four megabytes are written to it
        for (let written = 0; written < 5; written += 1) {
            connection.write(new Uint8Array(1024 * 1024));
        }
        await connection.drained();

        // Then - its connection is gone, and nothing waits for it
        expect(stream.destroyed).toBe(true);
    });

    test('a connection closed with bytes unread is let go', async () => {
        // Given - a guest whose words nobody read
        const { stream } = channel();
        const connection = inwardOver(stream);
        stream.push('never read');
        const over = EventEmitter.once(stream, 'close');

        // When - the connection is closed twice
        connection.close();
        connection.close();
        await over;

        // Then - the channel is freed, and a read answers the end
        expect(stream.destroyed).toBe(true);
        await expect(connection.read()).resolves.toBeUndefined();
    });

    test('a connection closed whose guest never takes its end is cut after a while', async () => {
        // Given - a guest that takes nothing, whose connection closed may linger for twenty milliseconds
        const { stream } = channel(false);
        const connection = inwardOver(stream, 20);
        connection.write(bytes('waiting'));
        connection.close();
        const before = stream.destroyed;

        // When - they pass
        await Bun.sleep(40);

        // Then - it stood till then, and is gone
        expect([before, stream.destroyed]).toStrictEqual([false, true]);
        await expect(connection.read()).resolves.toBeUndefined();
    });

    test('what a guest sends after the close is dropped, and nothing more is written to it', async () => {
        // Given - a connection closed that still has words on their way
        const { sent, stream } = channel(false);
        const connection = inwardOver(stream);
        connection.write(bytes('before'));
        connection.close();
        await Bun.sleep(1);

        // When - more comes, and more is written
        stream.push('more');
        connection.write(bytes('late'));
        await Bun.sleep(1);

        // Then - neither is kept, and the words before the close still wait for the guest
        expect(stream.readableLength).toBe(0);
        expect(Buffer.concat(sent).toString()).toBe('before');
        expect([stream.writableLength, stream.destroyed]).toStrictEqual([6, false]);
        stream.destroy();
    });

    test('a channel that breaks or closes with no end is the end of its reader, and of nothing else', async () => {
        // Given - two readers that wait
        const [broken, cut] = [channel().stream, channel().stream];
        const reading = [inwardOver(broken).read(), inwardOver(cut).read()];

        // When - one channel breaks, the other is only closed
        broken.emit('error', new Error('the channel broke'));
        cut.destroy();

        // Then - both read the end
        await expect(Promise.all(reading)).resolves.toStrictEqual([undefined, undefined]);
        expect(broken.destroyed).toBe(true);
    });

    test('a connection to a guest says its end', async () => {
        // Given - a guest reached
        const { emit, shell } = guest(() => undefined);

        // When - its connection closes
        emit('close');

        // Then - nobody here ended it
        await expect(shell.gone).resolves.toBeUndefined();
    });
});
