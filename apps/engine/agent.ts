import type {
    Connection as Accepted,
    Held,
    Listener as Listening,
    Peer,
} from '@spwn/core/engine/system/contract';
import type { Connection } from '@spwn/core/kernel/command/lines';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Bound } from './bounded.ts';
import { closedOn, drained, leaving, peerOf, serve, tracked, write } from './serve.ts';
import type { Logged } from './serve.ts';
import { share, Shares } from './shares.ts';

// value: the agent's socket, by its bare name in the folder the engine works in, beside the engine's own.
export const agentSocket = 'agent.sock';

// value: the ssh agent served over one connection of the engine's own user.
export type Agent = (context: Context, connection: Connection) => Promise<void>;

async function answered(context: Context, connection: Accepted, serving: Agent): Promise<void> {
    const unwatch = closedOn(context, () => {
        connection.close();
    });
    try {
        await serving(context, connection);
    } finally {
        unwatch();
        connection.close();
    }
}

// value: what the agent is handed beside its folder: the agent, the reader of a connection's peer, the engine's user,
// and the log it says a connection closed unanswered in.
type Asked = Logged & {
    readonly agent: Agent | undefined;
    readonly bound?: Bound | undefined;
    readonly peer: Peer | undefined;
    readonly user: number;
};

async function agented(
    context: Context,
    listener: Listening,
    asked: Asked & { readonly agent: Agent },
): Promise<void> {
    const each = new Set<Promise<void>>();
    const lingering = new Set<Promise<void>>();
    const say = (says: string): void => {
        write(asked.log, asked.now(), { about: 'engine', says: `${agentSocket}: ${says}` });
    };
    const shares = new Shares(share, say);
    for (
        let connection = await listener.accept();
        connection !== undefined;
        connection = await listener.accept()
    ) {
        const peer = await peerOf(asked.peer, connection.raw, asked.user);
        if ('refused' in peer) {
            connection.close();
            if (peer.refused !== undefined) {
                say(peer.refused);
            }
            continue;
        }
        const one = shares.let(peer.pid, connection, (refused) => {
            refused.close();
        });
        if ('gone' in one) {
            tracked(lingering, async () => {
                await leaving(context, connection, one.gone);
            });
            continue;
        }
        tracked(each, async () => {
            try {
                await answered(context, connection, asked.agent);
            } finally {
                tracked(lingering, one.left);
            }
        });
    }
    await drained(each, asked, 'agent connection');
}

// invariant: the agent's socket is bound on its bare name in the folder the engine holds by its descriptor, made 0600
// by the mask the system binds it under, and a socket left at that name by an engine killed before is removed first. A
// connection is served only when the kernel says its peer runs as the engine's own user, as the engine's own are: a
// peer of another user, one whose user cannot be read, or any peer when no reader of a peer is handed, is closed
// unanswered, and the log says so in one line, as the engine's socket does. A program holds no more of its connections
// than its share (`shares.ts`): one past it is closed. Each connection is served on its own and
// ends when the engine does, waited for no longer than the grace it is handed; the socket is removed when the agent is
// let go. With no agent, nothing is bound.
export async function agent(
    context: Context,
    folder: Held,
    asked: Asked,
): Promise<(() => Promise<void>) | string> {
    const served = asked.agent;
    if (served === undefined) {
        return async () => {
            await Promise.resolve();
        };
    }
    if ((await folder.socket(agentSocket)) !== undefined) {
        await folder.remove(agentSocket);
    }
    const listener: Listening | string = await folder.listen(agentSocket);
    if (typeof listener === 'string') {
        return listener;
    }
    const serving = agented(context, listener, { ...asked, agent: served });
    const unwatch = closedOn(context, () => {
        listener.stop();
    });
    return async () => {
        unwatch();
        listener.stop();
        await serving;
        await folder.remove(agentSocket);
    };
}

// invariant: the agent of ssh is served beside the calls, and let go once they end, however they end.
export async function besideAgent(
    context: Context,
    folder: Held,
    listener: Listening,
    asked: Parameters<typeof serve>[2] & {
        readonly agent: Agent | undefined;
        // value: the line the log closes with once the calls end; none says `closed`.
        readonly closing?: (() => string) | undefined;
    },
): Promise<void> {
    const { log, now } = asked;
    const unagent = await agent(context, folder, asked);
    try {
        if (typeof unagent === 'string') {
            write(log, now(), {
                about: 'engine',
                says: `the agent of ssh has no socket: ${unagent}`,
            });
        }
        await serve(context, listener, asked);
        write(log, now(), { about: 'engine', says: asked.closing?.() ?? 'closed' });
    } finally {
        if (typeof unagent !== 'string') {
            await unagent();
        }
    }
}
