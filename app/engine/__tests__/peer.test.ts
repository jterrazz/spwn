import { join } from 'node:path';

import { bind } from '@spwn/core/kernel/call/call';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { statusOf } from '@spwn/core/engine/engine/contract';
import type { Peer } from '@spwn/core/engine/system/contract';

import { asked, cleared, grounded, kept } from './__setup__/ground.ts';

const user = process.getuid?.() ?? -1;
const came = process.cwd();

afterEach(() => {
    process.chdir(came);
    cleared();
});

// value: the line the engine's log says for a connection it closed unanswered.
const unanswered =
    "a connection of a user other than the engine's, or of no user the kernel says, was closed unanswered";

const open = bind(statusOf, async () => await Promise.resolve({ open: true, pid: 0, since: '', socket: '' }));

// value: what one connection to the engine's socket reads back to the status asked on it, the peer of the connection
// read by `peer`, and what the engine's log said meanwhile.
async function status(peer: ((local: Peer) => Peer) | undefined): Promise<readonly [string, string]> {
    const g = grounded();
    process.chdir(g.p.state);
    const p = g.p.with({ calls: [open], peer: peer?.(g.local.peer) });
    const bound = p.bound(g.folder);
    if ('refused' in bound) {
        throw bound.refused;
    }
    const log = kept();
    const [context, cancel] = withCancel(background());
    const served = p.serve(context, bound.listener, log);
    const read = await asked(join(g.p.state, 'engine.sock'), '{"call":"engine.status","input":{}}');
    cancel();
    await served;
    p.unbound(g.folder, bound.listener, bound.made);
    g.folder.close();
    return [read, log.lines()];
}

describe('peer', () => {
    test('testTheEngineAnswersAPeerOfItsOwnUser', async () => {
        // Given - a connection whose peer is read as the engine's own user
        const [read, log] = await status(() => () => ({ value: user }));

        // Then - it reads the status, and the log says no refusal
        expect([read.includes('"open":true'), log.includes(unanswered)]).toStrictEqual([true, false]);
    });

    test('testTheEngineAnswersItsOwnUserAsTheKernelSaysIt', async () => {
        // Given - a connection whose peer the kernel reads, through the door
        const [read, log] = await status((local) => local);

        // Then - it is the engine's own user, so it reads the status
        expect([read.includes('"open":true'), log.includes(unanswered)]).toStrictEqual([true, false]);
    });

    test('testTheEngineClosesAPeerOfAnotherUserUnansweredAndSaysSo', async () => {
        // Given - a connection whose peer is read as another user
        const [read, log] = await status(() => () => ({ value: user + 1 }));

        // Then - it reads nothing, and the log says so in one line
        expect([read, log.includes(`\tengine\t${unanswered}\n`)]).toStrictEqual(['', true]);
    });

    test('testTheEngineClosesAPeerWhoseUserCannotBeReadUnanswered', async () => {
        // Given - a connection whose peer the kernel cannot read
        const [read, log] = await status(() => () => ({ errno: 1 }));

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
        // Given - the kernel's reader of a peer, asked of a socket that listens and of both ends of a TCP connection
        const g = grounded();
        const p = g.p.with({ peer: g.local.peer });
        const far = Promise.withResolvers<object>();
        const tcp = Bun.listen({
            hostname: '127.0.0.1',
            port: 0,
            socket: { data: () => undefined, open: (one) => far.resolve(one) },
        });
        const near = await Bun.connect({
            hostname: '127.0.0.1',
            port: tcp.port,
            socket: { data: () => undefined },
        });
        const told = [p.owned(tcp), p.owned(near), p.owned(await far.promise)];
        const said = [g.local.peer(tcp), g.local.peer(near)];
        near.end();
        tcp.stop(true);
        g.folder.close();

        // Then - none is owned, as the door says none is a connection of a local socket
        expect(told).toStrictEqual([false, false, false]);
        expect(said.map((one) => 'errno' in one)).toStrictEqual([true, true]);
    });
});
