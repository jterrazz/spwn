import type { Held, Peer } from '@spwn/core/engine/system/contract';
import type { Connection } from '@spwn/core/kernel/command/lines';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { listened } from './listened.ts';
import type { Accepted, Listening } from './listened.ts';
import { closedOn, owned, tracked } from './serve.ts';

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

async function agented(
    context: Context,
    listener: Listening,
    asked: { readonly agent: Agent; readonly peer: Peer | undefined },
): Promise<void> {
    const each = new Set<Promise<void>>();
    for (
        let connection = await listener.accept();
        connection !== undefined;
        connection = await listener.accept()
    ) {
        if (owned(asked.peer, connection.raw)) {
            const one = connection;
            tracked(each, async () => {
                await answered(context, one, asked.agent);
            });
        } else {
            connection.close();
        }
    }
    await Promise.all(each);
}

// invariant: the agent's socket is bound on its bare name in the folder the engine moved into by its descriptor, made
// 0600 by the mask it is bound under, and a socket left at that name by an engine killed before is removed first. A
// connection is served only when the kernel says its peer runs as the engine's own user, as the engine's own are: a
// peer of another user, one whose user cannot be read, or any peer when no reader of a peer is handed, is closed
// unanswered. Each connection is served on its own and ends when the engine does; the socket is removed when the
// agent is let go. With no agent, nothing is bound.
export function agent(
    context: Context,
    folder: Held,
    asked: { readonly agent: Agent | undefined; readonly peer: Peer | undefined },
): (() => Promise<void>) | string {
    const served = asked.agent;
    if (served === undefined) {
        return async () => {
            await Promise.resolve();
        };
    }
    if (folder.socket(agentSocket) !== undefined) {
        folder.remove(agentSocket);
    }
    const before = process.umask(0o177);
    let listener: Listening;
    try {
        listener = listened(agentSocket);
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    } finally {
        process.umask(before);
    }
    const serving = agented(context, listener, { agent: served, peer: asked.peer });
    const unwatch = closedOn(context, () => {
        listener.stop();
    });
    return async () => {
        unwatch();
        listener.stop();
        await serving;
        folder.remove(agentSocket);
    };
}
