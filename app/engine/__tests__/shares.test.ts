import { statusOf } from '@spwn/core/engine/engine/contract';
import type { Connection, Peer } from '@spwn/core/engine/system/contract';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { connect } from 'node:net';
import type { Socket } from 'node:net';

import { serve } from '../serve.ts';
import { Shares } from '../shares.ts';
import type { Share } from '../shares.ts';
import { unbound } from '../unbound.ts';
import { asked, cleared, grounded, kept } from './__setup__/ground.ts';

const user = process.getuid?.() ?? -1;
const came = process.cwd();
const status = '{"call":"engine.status","input":{}}';
const mebibyte = 1024 * 1024;

afterEach(() => {
    process.chdir(came);
    cleared();
});

const open = bind(
    statusOf,
    async () => await Promise.resolve({ open: true, pid: 0, since: '', socket: '' }),
);

// value: a connection that says nothing, what it was told, and its end.
async function silent(path: string): Promise<{ ended: Promise<string>; socket: Socket }> {
    const socket = connect(path);
    const ended = Promise.withResolvers<string>();
    let read = '';
    socket.on('data', (chunk) => {
        read += String(chunk);
    });
    socket.on('error', () => undefined);
    socket.on('close', () => {
        ended.resolve(read);
    });
    await new Promise((resolve) => {
        socket.on('connect', resolve);
    });
    return { ended: ended.promise, socket };
}

// value: what a connection reads back to a line written whole, however long.
async function whole(path: string, line: string): Promise<string> {
    const { ended, socket } = await silent(path);
    socket.write(`${line}\n`);
    return await ended;
}

// value: the line that asks the status, with blanks in it to the size given.
function padded(size: number): string {
    return `{"call":"engine.status",${' '.repeat(size - status.length)}"input":{}}`;
}

// value: how a read ended.
async function settled(read: Promise<unknown> | undefined): Promise<string> {
    try {
        await read;
        return 'read';
    } catch {
        return 'refused';
    }
}

// value: a connection a proof sends the bytes of, whose reader leaves `waits` bytes of what is written unread.
function wired(waits = 0): {
    readonly closed: () => boolean;
    readonly connection: Connection;
    readonly cut: () => boolean;
    readonly send: (chunk: Uint8Array | undefined) => void;
    readonly wrote: () => string;
} {
    const sent: (Uint8Array | undefined)[] = [];
    let reading: ((chunk: Uint8Array | undefined) => void) | undefined;
    let ended = '';
    let written = '';
    return {
        closed: () => ended === 'closed',
        connection: {
            close: () => {
                ended ||= 'closed';
            },
            cut: () => {
                ended = 'cut';
            },
            raw: {},
            read: async () => {
                if (sent.length > 0) {
                    return sent.shift();
                }
                const { promise, resolve } = Promise.withResolvers<Uint8Array | undefined>();
                reading = resolve;
                return await promise;
            },
            waiting: () => (ended === 'cut' || written === '' ? 0 : waits),
            write: (bytes) => {
                written += new TextDecoder().decode(bytes);
            },
        },
        cut: () => ended === 'cut',
        send: (chunk) => {
            const told = reading;
            reading = undefined;
            if (told === undefined) {
                sent.push(chunk);
            } else {
                told(chunk);
            }
        },
        wrote: () => written,
    };
}

// value: an engine's socket served within a share, each connection of the process `whose` names when it is accepted.
async function serving<T>(
    share: Share,
    whose: () => number,
    proof: (path: string, log: () => string) => Promise<T>,
    call: Handler = open,
): Promise<T> {
    const g = await grounded();
    process.chdir(g.p.state);
    const bound = await g.p.bound(g.folder);
    if ('refused' in bound) {
        throw bound.refused;
    }
    const log = kept();
    const [context, cancel] = withCancel(background());
    const peer: Peer = async () => await Promise.resolve({ pid: whose(), value: user });
    const ended = serve(context, bound.listener, {
        calls: [call],
        log,
        now: () => g.local.now(),
        peer,
        share,
        user,
    });
    try {
        return await proof(g.p.socket(), log.lines);
    } finally {
        cancel();
        await ended;
        await unbound(g.folder, bound.listener, bound.made);
        await g.folder.close();
    }
}

describe('shares', () => {
    test('a program past its connections is told why, and another is answered all along', async () => {
        // Given - a program that holds its three connections and says nothing on them
        let pid = 7;
        const told = await serving(
            { bytes: mebibyte, connections: 3 },
            () => pid,
            async (path, log) => {
                const held = [await silent(path), await silent(path), await silent(path)];

                // When - it asks for two more, another program asks, then the first lets one go and asks again
                const first = await asked(path, status);
                const more = [first, await asked(path, status)];
                pid = 8;
                const other = await asked(path, status);
                pid = 7;
                held[0]?.socket.destroy();
                await held[0]?.ended;
                let again = '';
                for (let tries = 0; tries < 100 && !again.includes('"open":true'); tries += 1) {
                    again = await asked(path, status);
                }
                for (const one of held) {
                    one.socket.destroy();
                }
                return { again, log: log(), more, other };
            },
        );

        // Then - each past the share reads the refusal, the other its answer, and the first is answered once it let go
        const why = 'one program (pid 7) already holds 3 connections to Spwn, the most it may';
        expect(
            told.more.map((one) => [one.includes('"engine.busy"'), one.includes(why)]),
        ).toStrictEqual([
            [true, true],
            [true, true],
        ]);
        expect([told.other, told.again].map((one) => one.includes('"open":true'))).toStrictEqual([
            true,
            true,
        ]);
        expect(told.log.split(why).length - 1).toBe(1);
    });

    test('a program that asks without end is told and closed, and another is answered', async () => {
        // Given - a program held to one mebibyte, and a line of it that never ends
        let pid = 7;
        const told = await serving(
            { bytes: mebibyte, connections: 3 },
            () => pid,
            async (path) => {
                const { ended, socket } = await silent(path);
                const piece = Buffer.alloc(mebibyte / 4, 'a');

                // When - it writes 8 MiB, a quarter of one at a time, and another program asks once it was closed
                for (let sent = 0; sent < 32 && !socket.destroyed; sent += 1) {
                    socket.write(piece);
                    await Bun.sleep(1);
                }
                socket.end();
                const read = await ended;
                pid = 8;
                return { other: await asked(path, status), read };
            },
        );

        // Then - it was told it holds too much, and the other reads its answer
        expect(told.read).toContain('one program (pid 7) makes Spwn hold more than 1 MiB for it');
        expect(told.other).toContain('"open":true');
    });

    test('a line refused while its sender is silent is let go at once, and what it held is no longer held', async () => {
        // Given - a program of one mebibyte with two lines begun, the heavier one silent since
        const shares = new Shares({ bytes: mebibyte, connections: 4 }, () => undefined);
        const heavy = wired();
        const light = wired();
        const lets = [shares.let(7, heavy.connection), shares.let(7, light.connection)];
        const [one, other] = lets.map((each) => ('gone' in each ? undefined : each.connection));
        heavy.send(new Uint8Array(700 * 1024));
        await one?.read();
        const waiting = settled(one?.read());

        // When - the other passes the share, then sends as much again
        light.send(new Uint8Array(400 * 1024));
        const first = await settled(other?.read());
        light.send(new Uint8Array(400 * 1024));
        const second = await settled(other?.read());

        // Then - the silent read ended with nothing sent, told why, and the other goes on within the share
        expect(heavy.wrote()).toContain('"engine.busy"');
        expect([await waiting, first, second, light.wrote()]).toStrictEqual([
            'refused',
            'read',
            'read',
            '',
        ]);
    });

    test('a call already running is never told it was refused, whatever its program asks next', async () => {
        // Given - a call of 700 KiB that runs, in a program held to one mebibyte
        const running = Promise.withResolvers<undefined>();
        const begun = Promise.withResolvers<undefined>();
        const slow = bind(statusOf, async () => {
            begun.resolve(undefined);
            await running.promise;
            return { open: true, pid: 0, since: '', socket: '' };
        });
        const told = await serving(
            { bytes: mebibyte, connections: 3 },
            () => 7,
            async (path) => {
                const call = whole(path, padded(700 * 1024));
                await begun.promise;

                // When - the program begins 600 KiB on another connection
                const more = await silent(path);
                more.socket.write(Buffer.alloc(600 * 1024, 'a'));
                await Bun.sleep(100);
                running.resolve(undefined);
                more.socket.end();
                return { call: await call, more: await more.ended };
            },
            slow,
        );

        // Then - the call reads its answer alone, and the line that never became a call reads the refusal
        expect([told.call.includes('"open":true'), told.call.includes('failure')]).toStrictEqual([
            true,
            false,
        ]);
        expect(told.more).toContain('"engine.busy"');
    });

    test('a call that runs for a program that does not read is cut, and told nothing', async () => {
        // Given - a call begun, whose answer waits for its reader past the share
        const shares = new Shares({ bytes: mebibyte, connections: 4 }, () => undefined);
        const wire = wired(2 * mebibyte);
        const one = shares.let(7, wire.connection);
        wire.send(Buffer.from(`${status}\n`));

        // When - it writes on
        if (!('gone' in one)) {
            await one.connection.read();
            one.connection.write(Buffer.from('each'));
        }

        // Then - its connection ended with no word of a refusal
        expect([wire.cut(), wire.wrote()]).toStrictEqual([true, 'each']);
    });

    test('a line refused by its own last bytes never becomes a call', async () => {
        // Given - a call that counts its runs, in a program held to one mebibyte
        let ran = 0;
        const counting = bind(statusOf, async () => {
            ran += 1;
            return await Promise.resolve({ open: true, pid: 0, since: '', socket: '' });
        });

        // When - a line a little past the share is sent whole, its end with its last bytes
        const read = await serving(
            { bytes: mebibyte, connections: 3 },
            () => 7,
            async (path) => await whole(path, padded(mebibyte + 512)),
            counting,
        );

        // Then - it is told it was refused, and it never ran
        expect([read.includes('"engine.busy"'), ran]).toStrictEqual([true, 0]);
    });

    test('a refused connection that ended is counted no more, so the next is always told why', async () => {
        // Given - a program that holds both its connections
        const shares = new Shares({ bytes: mebibyte, connections: 2 }, () => undefined);
        shares.let(7, wired().connection);
        shares.let(7, wired().connection);

        // When - it asks five times more, each refused one ending before the next
        const read: boolean[] = [];
        for (let time = 0; time < 5; time += 1) {
            const wire = wired();
            const one = shares.let(7, wire.connection);
            await Bun.sleep(0);
            read.push(wire.closed());
            wire.send(undefined);
            await ('gone' in one ? one.gone : undefined);
        }

        // Then - each was read out, none closed before its program could read why
        expect(read).toStrictEqual([false, false, false, false, false]);
    });

    test('bytes no one reads wait with their sender, and are all read once asked', async () => {
        // Given - a connection the engine reads nothing of, and 8 MiB written to it
        const g = await grounded();
        process.chdir(g.p.state);
        const bound = await g.p.bound(g.folder);
        if ('refused' in bound) {
            throw bound.refused;
        }
        const { socket } = await silent(g.p.socket());
        const connection = await bound.listener.accept();
        socket.write(Buffer.alloc(8 * mebibyte, 'a'));
        await Bun.sleep(100);
        const left = socket.writableLength;

        // When - they are read to their end
        socket.end();
        let read = 0;
        for (
            let chunk = await connection?.read();
            chunk !== undefined;
            chunk = await connection?.read()
        ) {
            read += chunk.length;
        }
        connection?.close();
        await unbound(g.folder, bound.listener, bound.made);
        await g.folder.close();

        // Then - most had waited with the sender, and none was lost
        expect([left > 4 * mebibyte, read]).toStrictEqual([true, 8 * mebibyte]);
    });

    test('the kernel names the process at the other end of a connection', async () => {
        // Given - a connection of this process to a socket of its own
        const g = await grounded();
        process.chdir(g.p.state);
        const bound = await g.p.bound(g.folder);
        if ('refused' in bound) {
            throw bound.refused;
        }
        const { socket } = await silent(g.p.socket());
        const connection = await bound.listener.accept();
        const told = await g.local.peer(connection?.raw ?? {});
        socket.destroy();
        await unbound(g.folder, bound.listener, bound.made);
        await g.folder.close();

        // Then - it is this process, of this user
        expect(told).toStrictEqual({ pid: process.pid, value: user });
    });
});
