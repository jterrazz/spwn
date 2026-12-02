import { statusOf } from '@spwn/core/engine/engine/contract';
import type { Peer } from '@spwn/core/engine/system/contract';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';

import { unbound } from '../engine.ts';
import { owned, serve } from '../serve.ts';
import { asked, cleared, grounded, kept } from './__setup__/ground.ts';
import { recorded, releasedCalls } from './serve.fixtures.ts';

const user = process.getuid?.() ?? -1;
const came = import.meta.dir;

afterEach(() => {
    process.chdir(came);
    cleared();
});

// value: the line the engine's log says for a connection it closed unanswered.
const unanswered =
    "a connection of a user other than the engine's, or of no user the kernel says, was closed unanswered";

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

        // Then - it reads nothing, and the log says so
        expect([read, log.includes(unanswered)]).toStrictEqual(['', true]);
    });

    test('testTheEngineAnswersNoPeerWhenNoUserIsRead', async () => {
        // Given - an engine handed no reader of a peer
        const [read, log] = await status(undefined);

        // Then - no connection is answered, and the log says so
        expect([read, log.includes(unanswered)]).toStrictEqual(['', true]);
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

    test('the lines the desktop recorded cross the engine socket as the Go engine answered them, byte for byte', async () => {
        // Given - the recording the desktop replays, its lines of the calls the trial held, asked one connection each
        const askings = recorded();
        const [read] = await served(
            releasedCalls,
            (local) => local,
            askings.map((one) => one.asked),
        );

        // Then - the six lines, each answered as the recording holds it, to the byte
        expect([askings.length, read]).toStrictEqual([6, askings.map((one) => one.told)]);
    });
});
