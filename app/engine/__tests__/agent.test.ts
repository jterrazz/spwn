import { channels, compose } from '@spwn/core/engine/engine';
import type { Peer } from '@spwn/core/engine/system/contract';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';

import { agent, agentSocket } from '../agent.ts';
import { unanswered, unreadable, unreadAll } from '../serve.ts';
import { asked, cleared, grounded, kept } from './__setup__/ground.ts';

const user = process.getuid?.() ?? -1;
const came = process.cwd();
const encoder = new TextEncoder();

afterEach(() => {
    process.chdir(came);
    cleared();
});

// value: what a peer of the agent's socket reads back from one connection: the agent's one answered byte, or nothing
// when the connection is closed unanswered, how many times the agent served, and the line of the log that said why it
// closed one, none when it closed none.
async function answered(peer: Peer | undefined): Promise<readonly [string, number, string]> {
    const g = await grounded();
    process.chdir(g.p.state);
    let served = 0;
    const log = kept();
    const [context, cancel] = withCancel(background());
    const unagent = await agent(context, g.folder, {
        agent: async (_context, connection) => {
            served += 1;
            connection.write(encoder.encode('y'));
            await Promise.resolve();
        },
        log,
        now: () => 0,
        peer,
        user,
    });
    const read =
        typeof unagent === 'string' ? unagent : await asked(join(g.p.state, agentSocket), '');
    cancel();
    if (typeof unagent !== 'string') {
        await unagent();
    }
    await g.folder.close();
    return [
        read,
        served,
        [unanswered, unreadable(1), unreadAll]
            .filter((line) => log.lines().includes(`\tengine\t${agentSocket}: ${line}\n`))
            .join('|'),
    ];
}

// value: what one client of the agent's socket reads to a request the agent does not know: the bytes of its answer,
// joined by commas, or the system's word for why it could not connect.
async function failure(path: string): Promise<string> {
    const ended = Promise.withResolvers<string>();
    const read: number[] = [];
    try {
        const socket = await Bun.connect({
            socket: {
                close: () => {
                    ended.resolve(read.join(','));
                },
                data: (one, chunk) => {
                    read.push(...chunk);
                    if (read.length >= 5) {
                        one.end();
                    }
                },
                error: (_one, error) => {
                    ended.resolve(`error ${error.message}`);
                },
            },
            unix: path,
        });
        socket.write(Uint8Array.of(0, 0, 0, 1, 99));
    } catch (error) {
        return `refused ${error instanceof Error ? error.message : String(error)}`;
    }
    return await ended.promise;
}

describe('agent', () => {
    // invariant: a capacity floor, not a burst: a hundred at once stays under the backlog of 128 that macOS's
    // `kern.ipc.somaxconn` gives every socket, so what it holds is that the agent answers every client the system
    // admits, the link composed once and never per connection.
    test('the capacity floor of the agent of the composed engine, its link joined once: 400 clients in four waves of a hundred, each answered', async () => {
        // Given - the engine composed, its link joined once, its agent served on its socket with the system's own peer
        const g = await grounded();
        process.chdir(g.p.state);
        const core = compose({ started: { pid: 0, since: '', socket: '' } });
        core.link({ commit: '', version: '' }, channels(core.calls), core.calls);
        const [context, cancel] = withCancel(background());
        const unagent = await agent(context, g.folder, {
            agent: core.agent,
            log: kept(),
            now: () => 0,
            peer: g.local.peer,
            user,
        });
        const path = join(g.p.state, agentSocket);

        // When - 400 clients each ask it one request it does not know, in four waves of a hundred at once
        const answers: string[] = [];
        for (let wave = 0; wave < 4; wave += 1) {
            answers.push(
                ...(await Promise.all(
                    Array.from({ length: 100 }, async () => await failure(path)),
                )),
            );
        }
        cancel();
        if (typeof unagent !== 'string') {
            await unagent();
        }
        await g.folder.close();

        // Then - every client was answered the agent's failure, none refused
        const tally = new Map<string, number>();
        for (const one of answers) {
            tally.set(one, (tally.get(one) ?? 0) + 1);
        }
        expect([...tally]).toStrictEqual([['0,0,0,1,5', 400]]);
    });

    test('testTheAgentAnswersAPeerOfTheEnginesOwnUser', async () => {
        // Given - a connection whose peer is read as the engine's own user
        const told = await answered(async () => await Promise.resolve({ value: user }));

        // Then - it reads the agent's answer, served once, and the log closed none
        expect(told).toStrictEqual(['y', 1, '']);
    });

    test('testTheAgentClosesAPeerOfAnotherUserUnanswered', async () => {
        // Given - a connection whose peer is read as another user
        const told = await answered(async () => await Promise.resolve({ value: user + 1 }));

        // Then - it reads nothing, the agent never served, and the log says it was a user other than the engine's
        expect(told).toStrictEqual(['', 0, unanswered]);
    });

    test('testTheAgentClosesAPeerWhoseUserCannotBeReadUnanswered', async () => {
        // Given - a connection whose peer the kernel cannot read
        const told = await answered(async () => await Promise.resolve({ errno: 1 }));

        // Then - it reads nothing, and the log says the kernel could not read it, with its errno
        expect(told).toStrictEqual(['', 0, unreadable(1)]);
    });

    test('the agent closes a peer that left before it was read unanswered, with no line', async () => {
        // Given - a connection that was over before its peer was read
        const told = await answered(async () => await Promise.resolve({ gone: true }));

        // Then - it reads nothing, the agent never served, and the log says nothing of it
        expect(told).toStrictEqual(['', 0, '']);
    });

    test('the agent socket is bound for its owner alone, at mode 0600', async () => {
        // Given - an agent bound in the folder of the state
        const g = await grounded();
        process.chdir(g.p.state);
        const [context, cancel] = withCancel(background());
        const unagent = await agent(context, g.folder, {
            agent: async () => {
                await Promise.resolve();
            },
            log: kept(),
            now: () => 0,
            peer: async () => await Promise.resolve({ value: user }),
            user,
        });
        const bound = lstatSync(join(g.p.state, agentSocket));
        cancel();
        if (typeof unagent !== 'string') {
            await unagent();
        }
        await g.folder.close();

        // Then - a socket of this user's, which no one else may read or write
        expect([typeof unagent, bound.isSocket(), bound.uid, bound.mode % 0o1000]).toStrictEqual([
            'function',
            true,
            user,
            0o600,
        ]);
    });

    test('testTheAgentAnswersNoPeerWhenNoUserIsRead', async () => {
        // Given - an agent handed no reader of a peer
        const told = await answered(undefined);

        // Then - no connection is answered, and the log says this engine reads no peer
        expect(told).toStrictEqual(['', 0, unreadAll]);
    });
});
