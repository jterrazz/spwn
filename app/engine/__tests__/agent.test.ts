import type { Peer } from '@spwn/core/engine/system/contract';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';

import { agent, agentSocket } from '../agent.ts';
import { asked, cleared, grounded } from './__setup__/ground.ts';

const user = process.getuid?.() ?? -1;
const came = import.meta.dir;
const encoder = new TextEncoder();

afterEach(() => {
    process.chdir(came);
    cleared();
});

// value: what a peer of the agent's socket reads back from one connection: the agent's one answered byte, or nothing
// when the connection is closed unanswered, and how many times the agent served.
async function answered(peer: Peer | undefined): Promise<readonly [string, number]> {
    const g = await grounded();
    process.chdir(g.p.state);
    let served = 0;
    const [context, cancel] = withCancel(background());
    const unagent = await agent(context, g.folder, {
        agent: async (_context, connection) => {
            served += 1;
            connection.write(encoder.encode('y'));
            await Promise.resolve();
        },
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
    return [read, served];
}

describe('agent', () => {
    test('testTheAgentAnswersAPeerOfTheEnginesOwnUser', async () => {
        // Given - a connection whose peer is read as the engine's own user
        const told = await answered(async () => await Promise.resolve({ value: user }));

        // Then - it reads the agent's answer, served once
        expect(told).toStrictEqual(['y', 1]);
    });

    test('testTheAgentClosesAPeerOfAnotherUserUnanswered', async () => {
        // Given - a connection whose peer is read as another user
        const told = await answered(async () => await Promise.resolve({ value: user + 1 }));

        // Then - it reads nothing, and the agent never served
        expect(told).toStrictEqual(['', 0]);
    });

    test('testTheAgentClosesAPeerWhoseUserCannotBeReadUnanswered', async () => {
        // Given - a connection whose peer the kernel cannot read
        const told = await answered(async () => await Promise.resolve({ errno: 1 }));

        // Then - it reads nothing
        expect(told).toStrictEqual(['', 0]);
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

        // Then - no connection is answered
        expect(told).toStrictEqual(['', 0]);
    });
});
