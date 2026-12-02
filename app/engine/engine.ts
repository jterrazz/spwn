import { join } from 'node:path';

import type { Opened, Held, Identity, Peer } from '@spwn/core/engine/system/contract';
import { brick } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Connection } from '@spwn/core/kernel/command/lines';
import { serve as answer } from '@spwn/core/kernel/command/wire';
import { socket as socketName } from '@spwn/core/kernel/configuration/place';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { failed, FailureError, refused } from '@spwn/core/kernel/failure/failure';
import { from, Mode } from '@spwn/core/kernel/failure/mode';

import { listened } from './listened.ts';
import type { Accepted, Listening } from './listened.ts';

export const held = new Mode({
    code: 'engine.held',
    repair: 'quit the Spwn Next that holds it, or wait for it to end, then open it again',
    type: refused,
    when: 'another engine answers on this socket',
});

export const foreign = new Mode({
    code: 'engine.foreign',
    repair: 'move aside what stands at that place, then open Spwn again: the engine makes its own folder there',
    type: refused,
    when: "a folder the engine works in is not spwn-next's own",
});

export const unplaced = new Mode({
    code: 'engine.unplaced',
    repair: 'set HOME to an absolute path, written clean and short enough that the socket\'s path holds under 104 bytes, then open Spwn again',
    type: failed,
    when: 'the engine has no place to answer on',
});

// value: the bytes a socket's path may not reach on every system the engine runs on: macOS's 104, its end included,
// the smallest. The engine binds on a bare name, but whoever asks it dials the whole path.
export const socketBytes = 104;

// value: the agent's socket, by its bare name in the folder the engine works in, beside the engine's own.
export const agentSocket = 'agent.sock';

// value: what the engine writes its log to, a line at a time.
export type Log = { readonly write: (line: string) => void };

// value: the ssh agent served over one connection of the engine's own user.
export type Agent = (context: Context, connection: Connection) => Promise<void>;

// value: the engine as the program runs it while it is open: the calls it answers, the home and the folder of the
// program's state its socket lies in, empty when the home gives none, the stream whose end closes it, the system it
// opens, the agent it serves beside its socket, the reader of a connection's peer, and its log.
export type Fields = {
    readonly agent?: Agent | undefined;
    readonly calls: readonly Handler[];
    readonly held?: ReadableStream<Uint8Array> | undefined;
    readonly home: string;
    readonly log?: Log | undefined;
    // value: the user the peer of a connection to the engine or to the agent runs as, as the kernel says it; none
    // reads no peer, so neither answers any. The engine's start reads it from the system it opened when none is given.
    readonly peer?: Peer | undefined;
    readonly state: string;
    // value: the system the engine opens at its start, the composition root's to name: the real one in a shipped
    // program, never chosen at run time.
    readonly system?: ((state: string, home: string) => Opened) | undefined;
};

// value: the line the engine's log says for a connection it closed unanswered.
const unanswered =
    "a connection of a user other than the engine's, or of no user the kernel says, was closed unanswered";

const nowhere: Log = { write: () => undefined };

// value: one line of the log: the time to the second, the part of the program it is about, and what it says, tab
// apart; a line that cannot be written is lost, and the engine goes on.
function write(log: Log, about: string, says: string): void {
    try {
        log.write(`${new Date().toISOString().replace(/\.\d{3}Z$/u, 'Z')}\t${about}\t${says}\n`);
    } catch {
        return;
    }
}

function same(one: Identity, other: Identity): boolean {
    return one.dev === other.dev && one.ino === other.ino;
}

// invariant: a call that fails is a line of the log, said under the noun of its call, by its code alone, never its
// input.
function logging(handler: Handler, log: Log): Handler {
    return {
        invoke: async (context, input, each) => {
            try {
                return await handler.invoke(context, input, each);
            } catch (error) {
                const meta = handler.meta();
                write(log, brick(meta), `${meta.name} refused: ${from(error).mode.code}`);
                throw error;
            }
        },
        meta: () => handler.meta(),
    };
}

function closedOn(context: Context, close: () => void): () => void {
    context.signal.addEventListener('abort', close, { once: true });
    if (context.signal.aborted) {
        close();
    }
    return () => {
        context.signal.removeEventListener('abort', close);
    };
}

async function drained(stream: ReadableStream<Uint8Array>): Promise<void> {
    const reader = stream.getReader();
    try {
        for (let read = await reader.read(); !read.done; read = await reader.read()) {
            continue;
        }
    } catch {
        return;
    }
}

export class Process {
    readonly fields: Fields;

    constructor(fields: Fields) {
        this.fields = fields;
    }

    get state(): string {
        return this.fields.state;
    }

    get home(): string {
        return this.fields.home;
    }

    with(changes: Partial<Fields>): Process {
        return new Process({ ...this.fields, ...changes });
    }

    socket(): string {
        return join(this.fields.state, socketName);
    }

    // invariant: the engine lives as long as the stream it is handed stays open, which is the stdin Spwn Next holds:
    // whatever way the parent ends, the pipe closes and the engine ends with it; SIGTERM and SIGINT end it the same
    // way. A socket whose path reaches `socketBytes` refuses it before anything, since no one could dial it. It opens
    // the system it is handed for its folder of state, which judges every folder from the home down and loads the door
    // from that folder alone; what refuses it ends the start as `foreign`, with the system's sentence. It moves into
    // that folder by its descriptor and stays there; its socket is bound by a bare name in it. A socket that still
    // answers at its place is another engine's and refuses it as `held`, anything there that is no socket refuses it,
    // and a socket that answers nobody is removed. What refused it is returned, for its face to tell.
    async run(context: Context): Promise<FailureError | undefined> {
        const { state, system } = this.fields;
        if (state === '') {
            return unplaced.of('');
        }
        const named = Buffer.byteLength(this.socket());
        if (named >= socketBytes) {
            return unplaced.of(`${this.socket()}: ${String(named)} bytes, and a socket's path holds fewer`);
        }
        if (system === undefined) {
            return unplaced.of(`${state}: no system was composed to open`);
        }
        const opened = system(state, this.fields.home);
        if ('refused' in opened) {
            return foreign.of(`${state}: ${opened.refused}`);
        }
        const folder = opened.local.held(state);
        if (typeof folder === 'string') {
            return foreign.of(`${state}: ${folder}`);
        }
        const came = process.cwd();
        try {
            const entered = folder.enter();
            if (entered !== undefined) {
                return unplaced.of(`${state}: ${entered}`);
            }
            return await this.with({ peer: this.fields.peer ?? opened.local.peer }).opened(context, folder);
        } finally {
            folder.close();
            process.chdir(came);
        }
    }

    private async opened(context: Context, folder: Held): Promise<FailureError | undefined> {
        const stale = await this.stale(folder);
        if (stale !== undefined) {
            return stale;
        }
        const bound = this.bound(folder);
        if ('refused' in bound) {
            return bound.refused;
        }
        const log = this.fields.log ?? nowhere;
        const [serving, end] = withCancel(context);
        const signals = ['SIGTERM', 'SIGINT'] as const;
        for (const signal of signals) {
            process.on(signal, end);
        }
        if (this.fields.held !== undefined) {
            void drained(this.fields.held).then(end);
        }
        write(log, 'engine', `opened, pid ${String(process.pid)}`);
        const unagent = this.agentOf(serving, folder);
        if (typeof unagent === 'string') {
            write(log, 'engine', `the agent of ssh has no socket: ${unagent}`);
        }
        await this.serve(serving, bound.listener, log);
        write(log, 'engine', 'closed');
        if (typeof unagent !== 'string') {
            await unagent();
        }
        this.unbound(folder, bound.listener, bound.made);
        for (const signal of signals) {
            process.off(signal, end);
        }
        return undefined;
    }

    // invariant: nothing is left at the socket's place once this answers nothing: a socket that answers is another
    // engine's; on no answer, a socket there is removed through the held folder, and anything else is refused and
    // left as it is.
    private async stale(folder: Held): Promise<FailureError | undefined> {
        const answers = await Bun.connect({ socket: { data: () => undefined }, unix: this.socket() }).then(
            (connection) => {
                connection.end();
                return true;
            },
            () => false,
        );
        if (answers) {
            return held.of(this.socket());
        }
        if (folder.socket(socketName) !== undefined) {
            folder.remove(socketName);
            return undefined;
        }
        return folder.at(this.socket()) === undefined
            ? undefined
            : unplaced.of(`${this.socket()}: not a socket`);
    }

    // invariant: the socket is bound on its bare name in the folder the engine works in, the held folder it moved into
    // by its descriptor, so no path is resolved at the bind, and made 0600 by the mask it is bound under. The socket
    // read through the descriptor is the one bound, and its path still leads to it, or the engine is refused and
    // removes what it bound through the descriptor alone.
    bound(
        folder: Held,
    ): { readonly listener: Listening; readonly made: Identity } | { readonly refused: FailureError } {
        const before = process.umask(0o177);
        let listener: Listening;
        try {
            listener = listened(socketName);
        } catch (error) {
            return { refused: unplaced.because(this.socket(), error) };
        } finally {
            process.umask(before);
        }
        const made = this.kept(folder, listener);
        return made instanceof FailureError ? { refused: made } : { listener, made };
    }

    kept(folder: Held, listener: { readonly stop: () => void }): FailureError | Identity {
        const made = folder.socket(socketName);
        if (made === undefined) {
            listener.stop();
            return foreign.of(`${this.state}: the socket was bound elsewhere`);
        }
        const there = folder.at(this.socket());
        if (there === undefined || !same(there, made)) {
            this.unbound(folder, listener, made);
            return foreign.of(`${this.state}: the socket was bound elsewhere`);
        }
        return made;
    }

    unbound(folder: Held, listener: { readonly stop: () => void }, made: Identity): void {
        listener.stop();
        const left = folder.socket(socketName);
        if (left !== undefined && same(left, made)) {
            folder.remove(socketName);
        }
    }

    // value: whether the kernel says the peer of a connection runs as the user the engine runs as.
    owned(connection: object): boolean {
        const { peer } = this.fields;
        if (peer === undefined) {
            return false;
        }
        const told = peer(connection);
        return 'value' in told && told.value === (process.getuid?.() ?? -1);
    }

    // invariant: beside the socket's mode, a connection is answered only when the kernel says its peer runs as the
    // engine's own user: a peer of another user, one whose user cannot be read, or any peer when no reader of a peer
    // is handed, is closed unanswered, and the log says so in one line. Each connection answers one call, and is
    // closed when it has answered or when the engine ends; this ends once the socket is let go and every connection
    // taken has answered.
    async serve(context: Context, listener: Listening, log: Log): Promise<void> {
        const handlers = this.fields.calls.map((handler) => logging(handler, log));
        const unwatch = closedOn(context, () => {
            listener.stop();
        });
        const taken = new Set<Promise<void>>();
        for (let connection = await listener.accept(); connection !== undefined; connection = await listener.accept()) {
            if (!this.owned(connection.raw)) {
                connection.close();
                write(log, 'engine', unanswered);
                continue;
            }
            const one = answered(context, connection, handlers);
            taken.add(one);
            void one.finally(() => taken.delete(one));
        }
        unwatch();
        await Promise.all(taken);
    }

    // invariant: the agent's socket is bound on its bare name in the folder the engine moved into by its descriptor,
    // made 0600, and a socket left at that name by an engine killed before is removed first. A connection is served
    // only when the kernel says its peer runs as the engine's own user, as the engine's own are. Each connection is
    // served on its own and ends when the engine does; the socket is removed when the agent is let go.
    agentOf(context: Context, folder: Held): (() => Promise<void>) | string {
        const { agent } = this.fields;
        if (agent === undefined) {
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
        const serving = this.agented(context, listener, agent);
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

    private async agented(context: Context, listener: Listening, agent: Agent): Promise<void> {
        const each = new Set<Promise<void>>();
        for (let connection = await listener.accept(); connection !== undefined; connection = await listener.accept()) {
            if (!this.owned(connection.raw)) {
                connection.close();
                continue;
            }
            const one = agentAnswered(context, connection, agent);
            each.add(one);
            void one.finally(() => each.delete(one));
        }
        await Promise.all(each);
    }
}

async function answered(context: Context, connection: Accepted, handlers: readonly Handler[]): Promise<void> {
    const unwatch = closedOn(context, () => {
        connection.close();
    });
    try {
        await answer(context, connection, handlers);
    } catch {
        return;
    } finally {
        unwatch();
        connection.close();
    }
}

async function agentAnswered(context: Context, connection: Accepted, agent: Agent): Promise<void> {
    const unwatch = closedOn(context, () => {
        connection.close();
    });
    try {
        await agent(context, connection);
    } catch {
        return;
    } finally {
        unwatch();
        connection.close();
    }
}
