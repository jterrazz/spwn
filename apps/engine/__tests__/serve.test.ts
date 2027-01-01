import { statusOf } from '@spwn/core/engine/engine/contract';
import type { Peer } from '@spwn/core/engine/system/contract';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { callingAs } from '@spwn/core/kernel/call/caller';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { guarded, One } from '../guarded.ts';
import { logFile, logFolder, logged } from '../log.ts';
import { quiet } from '../quiet.ts';
import { lineLength, owned, serve } from '../serve.ts';
import { unbound } from '../unbound.ts';
import { asked, cleared, grounded, heldAt, kept, short } from './support/ground.ts';
import { act } from './support/specimens.ts';

const user = process.getuid?.() ?? -1;
const came = process.cwd();

afterEach(() => {
    process.chdir(came);
    cleared();
});

// value: the lines the engine's log says for a connection it closed unanswered, one per cause:
// value: a peer of another user, one whose user the kernel could not read, with its errno, and one no reader reads.
const unanswered = "a connection of a user other than the engine's was closed unanswered";
const unreadable = (errno: number): string =>
    `a connection whose user the kernel could not read (errno ${String(errno)}) was closed unanswered`;
const unreadAll = 'a connection was closed unanswered: this engine reads no peer';

const open = bind(
    statusOf,
    async () => await Promise.resolve({ open: true, pid: 0, since: '', socket: '' }),
);

// value: what each line reads back from a connection of its own to the engine's socket, the peer of each read by
// `peer`, and what the engine's log said meanwhile.
async function served(
    calls: readonly Handler[],
    peer: ((local: Peer) => Peer) | undefined,
    lines: readonly string[],
): Promise<readonly [readonly string[], string]> {
    const g = await grounded();
    process.chdir(g.p.state);
    const bound = await g.p.bound(g.folder);
    if ('refused' in bound) {
        throw bound.refused;
    }
    const log = kept();
    const [context, cancel] = withCancel(background());
    const serving = serve(context, bound.listener, {
        calls,
        log,
        now: () => g.local.now(),
        peer: peer?.(g.local.peer),
        user,
    });
    const read: string[] = [];
    for (const line of lines) {
        read.push(await asked(g.p.socket(), line));
    }
    cancel();
    await serving;
    await unbound(g.folder, bound.listener, bound.made);
    await g.folder.close();
    return [read, log.lines()];
}

async function status(
    peer: ((local: Peer) => Peer) | undefined,
): Promise<readonly [string, string]> {
    const [[read = ''], log] = await served([open], peer, ['{"call":"engine.status","input":{}}']);
    return [read, log];
}

describe('serve', () => {
    test('a failure that holds the words of a machine is one line of the log, about the call, whatever they are', async () => {
        // Given - a call whose gate tells the log what a machine named, which reads as a line of the engine and colours
        const home = short();
        const state = join(home, 'state');
        const file = await logged(await heldAt(home, state));
        if (!('written' in file)) {
            throw file;
        }
        const forged = 'lab\r\n2026-11-30 09:00:00\tengine\topened\u001B[2J\u007F\u009B31m';
        const named = `${forged}\u2028\u2029\u202E\u2066\u0000${'x'.repeat(lineLength * 2)}`;
        const caller = { creation: 'dev@20261130T000000Z', id: 'dev' };
        const [call] = guarded(new One(), background(), {
            calls: [act('show', async () => await Promise.resolve({}))],
            gated: (handler, tell) => ({
                invoke: async () => {
                    tell(handler.meta(), `specimen show ${named}: no machine`, caller);
                    return await Promise.resolve({});
                },
                meta: () => handler.meta(),
            }),
            log: file,
            now: () => 0,
        });

        // When - a machine asks it
        const dev = callingAs(background(), caller);
        await call?.invoke(dev, '{}');
        await file.written();
        await file.closed();

        // Then - one line of three columns is kept, about the specimen, cut, with nothing a terminal obeys
        const lines = readFileSync(join(state, logFolder, logFile), 'utf8').split('\n');
        const [, about, says = ''] = lines[0]?.split('\t') ?? [];
        expect([lines.length, lines[1], lines[0]?.split('\t').length]).toStrictEqual([2, '', 3]);
        expect(about).toBe('specimen');
        expect(says).toStartWith('specimen show lab  2026-11-30 09:00:00 engine opened [2J');
        expect(says).not.toMatch(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/u);
        expect(says).toHaveLength(quiet.characters);
    });

    test('testTheEngineAnswersAPeerOfItsOwnUser', async () => {
        // Given - a connection whose peer is read as the engine's own user
        const [read, log] = await status(() => async () => await Promise.resolve({ value: user }));

        // Then - it reads the status, and the log says no refusal
        expect([read.includes('"open":true'), log.includes(unanswered)]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('testTheEngineAnswersItsOwnUserAsTheKernelSaysIt', async () => {
        // Given - a connection whose peer the kernel reads, through the door
        const [read, log] = await status((local) => local);

        // Then - it is the engine's own user, so it reads the status
        expect([read.includes('"open":true'), log.includes(unanswered)]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('testTheEngineClosesAPeerOfAnotherUserUnansweredAndSaysSo', async () => {
        // Given - a connection whose peer is read as another user
        const [read, log] = await status(
            () => async () => await Promise.resolve({ value: user + 1 }),
        );

        // Then - it reads nothing, and the log says so in one line
        expect([read, log.includes(`\tengine\t${unanswered}\n`)]).toStrictEqual(['', true]);
    });

    test('testTheEngineClosesAPeerWhoseUserCannotBeReadUnanswered', async () => {
        // Given - a connection whose peer the kernel cannot read
        const [read, log] = await status(() => async () => await Promise.resolve({ errno: 1 }));

        // Then - it reads nothing, and the log says the kernel could not read it, with its errno, never another user
        expect([
            read,
            log.includes(`\tengine\t${unreadable(1)}\n`),
            log.includes(unanswered),
        ]).toStrictEqual(['', true, false]);
    });

    test('a peer that left before it was read is closed with no line, and the next one is answered', async () => {
        // Given - an engine whose first connection is taken once its peer left and the runtime closed it
        const g = await grounded();
        process.chdir(g.p.state);
        const bound = await g.p.bound(g.folder);
        if ('refused' in bound) {
            throw bound.refused;
        }
        const { listener } = bound;
        const log = kept();
        const told: string[] = [];
        const [context, cancel] = withCancel(background());
        const serving = serve(
            context,
            {
                ...listener,
                accept: async () => {
                    const connection = await listener.accept();
                    if (told.length === 0) {
                        await connection?.settled();
                    }
                    return connection;
                },
            },
            {
                calls: [open],
                log,
                now: () => g.local.now(),
                peer: async (connection) => {
                    const one = await g.local.peer(connection);
                    told.push(Object.keys(one).join(' '));
                    return one;
                },
                user,
            },
        );

        // When - a client leaves at once, then another asks the status
        const early = await Bun.connect({ socket: { data: () => undefined }, unix: g.p.socket() });
        early.end();
        const read = await asked(g.p.socket(), '{"call":"engine.status","input":{}}');
        cancel();
        await serving;
        await unbound(g.folder, listener, bound.made);
        await g.folder.close();

        // Then - the first was gone, no user read for it, the second is answered, and the log says nothing
        expect([told[0], read.includes('"open":true'), log.lines()]).toStrictEqual([
            'gone',
            true,
            '',
        ]);
    });

    test('a peer that left while its connection is still held is never one that cannot be read', async () => {
        // Given - a connection whose other end is closed before the runtime hears of it
        const g = await grounded();
        const path = join(g.p.state, 'left.sock');
        const far = Promise.withResolvers<object>();
        const listening = Bun.listen({
            socket: {
                data: () => undefined,
                open: (one) => {
                    far.resolve(one);
                },
            },
            unix: path,
        });
        const near = await Bun.connect({ socket: { data: () => undefined }, unix: path });
        const connection = await far.promise;
        near.terminate();
        const told = await g.local.peer(connection);
        listening.stop(true);
        await g.folder.close();

        // Then - Linux still names its user and macOS says it is gone: neither answers a number
        expect('errno' in told).toBe(false);
    });

    test('testTheEngineAnswersNoPeerWhenNoUserIsRead', async () => {
        // Given - an engine handed no reader of a peer
        const [read, log] = await status(undefined);

        // Then - no connection is answered, and the log says it reads no peer, never another user
        expect([
            read,
            log.includes(`\tengine\t${unreadAll}\n`),
            log.includes(unanswered),
        ]).toStrictEqual(['', true, false]);
    });

    test('a socket that listens and a connection over the network are never the engine own user', async () => {
        // Given - the kernel's reader of a peer, asked of a TCP socket that listens and of both ends of a connection
        const g = await grounded();
        const far = Promise.withResolvers<object>();
        const tcp = Bun.listen({
            hostname: '127.0.0.1',
            port: 0,
            socket: {
                data: () => undefined,
                open: (one) => {
                    far.resolve(one);
                },
            },
        });
        const near = await Bun.connect({
            hostname: '127.0.0.1',
            port: tcp.port,
            socket: { data: () => undefined },
        });
        const { peer } = g.local;
        const told = [
            await owned(peer, tcp, user),
            await owned(peer, near, user),
            await owned(peer, await far.promise, user),
        ];
        const said = [await peer(tcp), await peer(near)].map((one) => 'errno' in one);
        near.end();
        tcp.stop(true);
        await g.folder.close();

        // Then - none is owned, as the door says none is a connection of a local socket
        expect([told, said]).toStrictEqual([
            [false, false, false],
            [true, true],
        ]);
    });
});
