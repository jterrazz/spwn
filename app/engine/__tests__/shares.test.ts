import { busy, statusOf } from '@spwn/core/engine/engine/contract';
import { bind } from '@spwn/core/kernel/call/call';

import { Shares } from '../shares.ts';
import { unbound } from '../unbound.ts';
import { asked, cleared, grounded } from './__setup__/ground.ts';
import {
    aborting,
    answeredWithin,
    large,
    mebibyte,
    padded,
    serving,
    settled,
    silent,
    status,
    unread,
    user,
    whole,
    wired,
} from './__setup__/sharing.ts';

const came = process.cwd();

afterEach(() => {
    process.chdir(came);
    cleared();
});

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

    test('a program that aborts its calls gets its share back, however often it does', async () => {
        // Given - a program held to three connections, that aborts three calls four times, their answers unread
        const answered = await serving(
            { bytes: 9 * mebibyte, connections: 3 },
            () => 7,
            async (path) => {
                const read: boolean[] = [];
                for (let round = 0; round < 4; round += 1) {
                    await aborting(path);

                    // When - it asks again, for two seconds at most, less than a closed connection lingers
                    read.push(await answeredWithin(path, 2000));
                }
                return read;
            },
            large,
        );

        // Then - it is answered after each round, so no aborted call kept its place
        expect(answered).toStrictEqual([true, true, true, true]);
    });

    test('a program refused reads what it holds too much of and what to do about it', async () => {
        // Given - a program of one connection and one mebibyte
        const told = await serving(
            { bytes: mebibyte, connections: 1 },
            () => 7,
            async (path) => {
                // When - it asks past its bytes, then past its connections
                const bytes = await whole(path, padded(mebibyte + 512));
                const held = await silent(path);
                const connections = await whole(path, status);
                held.socket.destroy();
                return [bytes, connections];
            },
        );

        // Then - each refusal is the engine's busy one, with its own advice in place of the general one
        const advice = [
            'ask less at once from that program, or quit it, then ask again',
            'let that program finish what it asked and close its connections, or quit it, then ask again',
        ];
        expect(
            told.map((line, at) => line.includes(busy.code) && line.includes(advice[at] ?? '?')),
        ).toStrictEqual([true, true]);
    });

    test('what a call asked is held no more once it ended, though its answer still waits', async () => {
        // Given - a call of 700 KiB that ended, whose connection is not over, in a program of one mebibyte
        const shares = new Shares({ bytes: mebibyte, connections: 4 }, () => undefined);
        const call = wired();
        const over = Promise.withResolvers<undefined>();
        const settling = async (): Promise<void> => {
            await over.promise;
        };
        const one = shares.let(7, { ...call.connection, settled: settling });
        call.send(Buffer.from(`${padded(700 * 1024)}\n`));
        const first = 'gone' in one ? 'refused' : await settled(one.connection.read());
        const leaving = 'gone' in one ? one.gone : one.left();

        // When - the program sends 700 KiB more on another
        const next = wired();
        const other = shares.let(7, next.connection);
        next.send(new Uint8Array(700 * 1024));
        const second = 'gone' in other ? 'refused' : await settled(other.connection.read());
        over.resolve(undefined);
        await leaving;

        // Then - it is within its share
        expect([first, second, next.wrote()]).toStrictEqual(['read', 'read', '']);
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
        expect(told.read).toContain('one program (pid 7) asks more than 1 MiB at once');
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

    test('answers nobody reads stay counted once their calls ended, by their bytes and by their connections', async () => {
        // Given - calls that each answer 700 KiB at once, and a program that reads none of three
        // When - it asks once more
        const byBytes = await unread({ bytes: mebibyte, connections: 9 });
        const byConnections = await unread({ bytes: 9 * mebibyte, connections: 3 });

        // Then - past a mebibyte unread one is cut, and past three connections the next is refused
        expect(byBytes.log).toContain('leaves more than 1 MiB of answers unread');
        expect(byConnections.next).toContain('already holds 3 connections');
    });

    test('a caller that reads its answer is not cut for what it asked', async () => {
        // Given - a call of 900 KiB that answers 700 KiB, in a program held to one mebibyte of each
        // When - its caller reads
        const read = await serving(
            { bytes: mebibyte, connections: 3 },
            () => 7,
            async (path) => await whole(path, padded(900 * 1024)),
            large,
        );

        // Then - it reads the answer whole
        expect([read.length > 700 * 1024, read.endsWith('}}\n')]).toStrictEqual([true, true]);
    });

    test('a line of a byte order mark alone is no call, so what follows it is still counted', async () => {
        // Given - a program of one mebibyte that sends the mark in two parts, then a line without end
        const shares = new Shares({ bytes: mebibyte, connections: 4 }, () => undefined);
        const wire = wired();
        const one = shares.let(7, wire.connection);
        const connection = 'gone' in one ? undefined : one.connection;
        const read: string[] = [];
        for (const chunk of [
            new Uint8Array([0xef]),
            new Uint8Array([0xbb, 0xbf, 0x0a]),
            new Uint8Array(700 * 1024),
            new Uint8Array(700 * 1024),
        ]) {
            // When - each part is read
            wire.send(chunk);
            read.push(await settled(connection?.read()));
        }

        // Then - it is refused past its share
        expect(read).toStrictEqual(['read', 'read', 'read', 'refused']);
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
