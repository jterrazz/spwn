import type { Held, Identity, Opened, Peer } from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import { lock as lockName, socket as socketName } from '@spwn/core/kernel/configuration/place';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { failed, FailureError, refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { join } from 'node:path';

import { agent } from './agent.ts';
import type { Agent } from './agent.ts';
import { holding } from './holding.ts';
import { listened } from './listened.ts';
import type { Listening } from './listened.ts';
import { serve, write } from './serve.ts';
import type { Log } from './serve.ts';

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
    repair: "set HOME to an absolute path, written clean and short enough that the socket's path holds under 104 bytes, then open Spwn again",
    type: failed,
    when: 'the engine has no place to answer on',
});

// value: the bytes a socket's path may not reach on every system the engine runs on: macOS's 104, its end included,
// the smallest. The engine binds on a bare name, but whoever asks it dials the whole path.
export const socketBytes = 104;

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
    // reads no peer, so neither answers any. The start reads it from the system it opened when none is given.
    readonly peer?: Peer | undefined;
    readonly state: string;
    // value: the system the engine opens at its start, the composition root's to name: the real one in a shipped
    // program, never chosen at run time.
    readonly system?: ((state: string, home: string) => Opened) | undefined;
};

const nowhere: Log = { write: () => undefined };

function same(one: Identity, other: Identity): boolean {
    return one.dev === other.dev && one.ino === other.ino;
}

// invariant: the process goes back to the folder it came from once the engine ends; a folder gone meanwhile leaves it
// where it is, and the engine's end is not refused for it.
function returned(came: string): void {
    try {
        process.chdir(came);
    } catch {
        return;
    }
}

// invariant: the socket is removed through the held folder only while what lies at its name is still the one bound,
// then let go. The runtime removes whatever lies at the bare name when it lets a socket go, so the engine lets it go
// only under the lock of its place, which no other engine can take meanwhile to bind there.
export function unbound(
    folder: Held,
    listener: { readonly stop: () => void },
    made: Identity,
): void {
    const left = folder.socket(socketName);
    if (left !== undefined && same(left, made)) {
        folder.remove(socketName);
    }
    listener.stop();
}

async function answers(path: string): Promise<boolean> {
    try {
        const connection = await Bun.connect({ socket: { data: () => undefined }, unix: path });
        connection.end();
        return true;
    } catch {
        return false;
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
    // that folder by its descriptor and stays there; its socket is bound by a bare name in it. What refused it is
    // returned, for its face to tell.
    async run(context: Context): Promise<FailureError | undefined> {
        const { state, system } = this.fields;
        if (state === '') {
            return unplaced.of('');
        }
        const named = Buffer.byteLength(this.socket());
        if (named >= socketBytes) {
            return unplaced.of(
                `${this.socket()}: ${String(named)} bytes, and a socket's path holds fewer`,
            );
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
            return await this.with({ peer: this.fields.peer ?? opened.local.peer }).opened(
                context,
                folder,
            );
        } finally {
            folder.close();
            returned(came);
        }
    }

    // invariant: the lock of the place is taken before anything at the socket's name is read, held while the socket
    // is bound, and let go once it is let go: a second engine is refused as `held` while the first holds it, so no
    // two engines ever judge, bind or let go of the socket at once.
    private async opened(context: Context, folder: Held): Promise<FailureError | undefined> {
        const locked = folder.lock(lockName);
        if ('busy' in locked) {
            return held.of(this.socket());
        }
        if ('refused' in locked) {
            return foreign.of(`${this.state}: ${locked.refused}`);
        }
        try {
            return await this.locked(context, folder);
        } finally {
            locked.release();
        }
    }

    private async locked(context: Context, folder: Held): Promise<FailureError | undefined> {
        const stale = await this.stale(folder);
        if (stale !== undefined) {
            return stale;
        }
        const bound = this.bound(folder);
        if ('refused' in bound) {
            return bound.refused;
        }
        const { calls, peer } = this.fields;
        const log = this.fields.log ?? nowhere;
        const [serving, end] = withCancel(context);
        const signals = ['SIGTERM', 'SIGINT'] as const;
        for (const signal of signals) {
            process.on(signal, end);
        }
        const holder = holding(this.fields.held);
        const watched = async (): Promise<void> => {
            await holder.ended;
            end();
        };
        void watched();
        write(log, 'engine', `opened, pid ${String(process.pid)}`);
        const unagent = agent(serving, folder, { agent: this.fields.agent, peer });
        if (typeof unagent === 'string') {
            write(log, 'engine', `the agent of ssh has no socket: ${unagent}`);
        }
        await serve(serving, bound.listener, { calls, log, peer });
        write(log, 'engine', 'closed');
        if (typeof unagent !== 'string') {
            await unagent();
        }
        unbound(folder, bound.listener, bound.made);
        holder.release();
        for (const signal of signals) {
            process.off(signal, end);
        }
        return undefined;
    }

    // invariant: nothing is left at the socket's place once this answers nothing: a socket that answers is another
    // engine's; on no answer, a socket there is removed through the held folder, and anything else is refused and
    // left as it is.
    private async stale(folder: Held): Promise<FailureError | undefined> {
        if (await answers(this.socket())) {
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
    ):
        | { readonly listener: Listening; readonly made: Identity }
        | { readonly refused: FailureError } {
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
            unbound(folder, listener, made);
            return foreign.of(`${this.state}: the socket was bound elsewhere`);
        }
        return made;
    }
}
