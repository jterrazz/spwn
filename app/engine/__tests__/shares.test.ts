import { statusOf } from '@spwn/core/engine/engine/contract';
import type { Peer } from '@spwn/core/engine/system/contract';
import { bind } from '@spwn/core/kernel/call/call';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { connect } from 'node:net';
import type { Socket } from 'node:net';

import { serve } from '../serve.ts';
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

// value: an engine's socket served within a share, each connection of the process `whose` names when it is accepted.
async function serving<T>(
    share: Share,
    whose: () => number,
    proof: (path: string, log: () => string) => Promise<T>,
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
        calls: [open],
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
