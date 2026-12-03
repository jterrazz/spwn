import type {
    Held,
    Hold,
    Identity,
    Listener,
    Local,
    Peer,
    System,
} from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import { lock as lockName, socket as socketName } from '@spwn/core/kernel/configuration/place';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { failed, FailureError, refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { join } from 'node:path';

import { besideAgent } from './agent.ts';
import type { Agent } from './agent.ts';
import { answers } from './answers.ts';
import type { Acts } from './ended.ts';
import { guarded, One } from './guarded.ts';
import { unheld, watched } from './holding.ts';
import { housing } from './housing.ts';
import { remembered } from './remembered.ts';
import type { Remember } from './remembered.ts';
import { write } from './serve.ts';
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

// value: the engine as the program runs it while it is open: the calls it answers and what it does with each act that
// ended (`Acts`), the home, the folders of its state and of its data, each empty when the home gives none, the stream
// whose end closes it, the system it opens, the agent it serves, the reader of a connection's peer, and its log.
export type Fields = Acts & {
    readonly agent?: Agent | undefined;
    readonly calls: readonly Handler[];
    readonly data?: string | undefined;
    // value: the stream the engine is held by, taken once it holds its place, so an engine refused before reads none.
    readonly held?: (() => Hold) | undefined;
    readonly home: string;
    readonly log?: Log | undefined;
    // value: what the parts set right on This Mac once the memory is open, the owner's ssh files first; a failure of it
    // is written in the log and the engine serves on.
    readonly open?: ((context: Context) => Promise<void>) | undefined;
    // value: the user the peer of a connection to the engine or to the agent runs as, as the kernel says it; none
    // reads no peer, so neither answers any. The start reads it from the system it opened when none is given.
    readonly peer?: Peer | undefined;
    readonly remember?: Remember | undefined;
    readonly state: string;
    // value: the system the engine opens at its start, the composition root's to name: the real one in a shipped
    // program, never chosen at run time.
    readonly system?: System | undefined;
};

function same(one: Identity, other: Identity): boolean {
    return one.dev === other.dev && one.ino === other.ino;
}

// invariant: the socket is removed through the held folder only while what lies at its name is still the one bound,
// then let go. The runtime removes whatever lies at the bare name when it lets a socket go, here and when `serve`
// stops the listener on the engine's end, so a socket is let go only under the lock of its place, in the held folder:
// no other engine can take that lock meanwhile to bind there, and no one else may write in that folder.
export async function unbound(
    folder: Held,
    listener: { readonly stop: () => void },
    made: Identity,
): Promise<void> {
    const left = await folder.socket(socketName);
    if (left !== undefined && same(left, made)) {
        await folder.remove(socketName);
    }
    listener.stop();
}

export class Process {
    readonly fields: Fields;

    constructor(fields: Fields) {
        this.fields = fields;
    }

    get state(): string {
        return this.fields.state;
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
    // from that folder alone; what refuses it ends the start as `foreign`, with the system's sentence. It holds that
    // folder by its descriptor and never moves into it: its socket is bound by a bare name in it, by the system. What
    // refused it is returned, for its face to tell.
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
        const looked = await housing(system.looked, this.fields.data, this.fields.home);
        if (looked !== undefined) {
            return foreign.of(looked);
        }
        const opened = await system.opened(state, this.fields.home);
        if ('refused' in opened) {
            return foreign.of(`${state}: ${opened.refused}`);
        }
        const folder = await opened.local.held(state);
        if (typeof folder === 'string') {
            return foreign.of(`${state}: ${folder}`);
        }
        try {
            return await this.with({ peer: this.fields.peer ?? opened.local.peer }).opened(
                context,
                folder,
                opened.local,
            );
        } finally {
            await folder.close();
        }
    }

    // invariant: the lock of the place is taken before anything at the socket's name is read, held while the socket
    // is bound, and let go once it is let go: a second engine is refused as `held` while the first holds it, so no
    // two engines ever judge, bind or let go of the socket at once.
    private async opened(
        context: Context,
        folder: Held,
        local: Local,
    ): Promise<FailureError | undefined> {
        const locked = await folder.lock(lockName);
        if ('busy' in locked) {
            return held.of(this.socket());
        }
        if ('refused' in locked) {
            return foreign.of(`${this.state}: ${locked.refused}`);
        }
        try {
            return await this.locked(context, folder, local);
        } finally {
            await locked.release();
        }
    }

    // invariant: a signal that ends the engine ends its process at once, the socket then the lock let go by the
    // system with nothing awaited; the end of the stream it is handed ends it by its own path.
    private async locked(
        context: Context,
        folder: Held,
        local: Local,
    ): Promise<FailureError | undefined> {
        const stale = await this.stale(folder, local);
        if (stale !== undefined) {
            return stale;
        }
        const housed = await housing(local.housed, this.fields.data, this.fields.home);
        if (housed !== undefined) {
            return foreign.of(housed);
        }
        const forget = await remembered(this.fields.remember, { folder, uid: local.uid }, (cause) =>
            unplaced.of(`${this.state}: ${cause}`),
        );
        if (forget instanceof FailureError) {
            return forget;
        }
        try {
            return await this.served(context, folder, local);
        } finally {
            await forget();
        }
    }

    // invariant: the socket is bound once the memory is open, and let go before it closes.
    private async served(
        context: Context,
        folder: Held,
        local: Local,
    ): Promise<FailureError | undefined> {
        const bound = await this.bound(folder);
        if ('refused' in bound) {
            return bound.refused;
        }
        const { calls, clock, ended, keep, peer } = this.fields;
        const log = this.fields.log ?? { write: () => undefined };
        const { now, uid: user } = local;
        const [serving, end] = withCancel(context);
        const unsignalled = local.signalled(() => local.exit(0));
        const holder = (this.fields.held ?? unheld)();
        const watching = watched(holder, end);
        try {
            write(log, now(), { about: 'engine', says: `opened, pid ${String(local.pid)}` });
            await this.opens(serving, log, now);
            await besideAgent(serving, folder, bound.listener, {
                agent: this.fields.agent,
                calls: guarded(new One(), serving, { calls, clock, ended, keep, log, now }),
                log,
                now,
                peer,
                user,
            });
        } finally {
            end();
            await unbound(folder, bound.listener, bound.made);
            await holder.release();
            await watching;
            unsignalled();
        }
        return undefined;
    }

    // invariant: what the parts set right on This Mac runs once the memory is open and before the first call is
    // served; what it refuses is written in the log, and the engine serves on (Go `engine.go:199`).
    private async opens(context: Context, log: Log, now: () => number): Promise<void> {
        const { open } = this.fields;
        if (open === undefined) {
            return;
        }
        try {
            await open(context);
        } catch (error) {
            write(log, now(), {
                about: 'engine',
                says: error instanceof Error ? error.message : String(error),
            });
        }
    }

    // invariant: nothing is left at the socket's place once this answers nothing: a socket that answers, or does not
    // within the dial's bound, is another engine's; on no answer, a socket there is removed through the held folder,
    // and anything else is refused and left as it is.
    private async stale(folder: Held, local: Local): Promise<FailureError | undefined> {
        if (await answers(this.socket(), { dial: local.dial, wait: local.wait })) {
            return held.of(this.socket());
        }
        if ((await folder.socket(socketName)) !== undefined) {
            await folder.remove(socketName);
            return undefined;
        }
        return (await folder.at(this.socket())) === undefined
            ? undefined
            : unplaced.of(`${this.socket()}: not a socket`);
    }

    // invariant: the socket is bound on its bare name in the folder the engine works in, through the descriptor that
    // holds it, so no path is resolved at the bind, and made 0600 by the mask the system binds it under. The socket
    // read through the descriptor is the one bound, and its path still leads to it, or the engine is refused and
    // removes what it bound through the descriptor alone.
    async bound(
        folder: Held,
    ): Promise<
        | { readonly listener: Listener; readonly made: Identity }
        | { readonly refused: FailureError }
    > {
        const listener = await folder.listen(socketName);
        if (typeof listener === 'string') {
            return { refused: unplaced.of(`${this.socket()}: ${listener}`) };
        }
        const made = await this.kept(folder, listener);
        return made instanceof FailureError ? { refused: made } : { listener, made };
    }

    async kept(
        folder: Held,
        listener: { readonly stop: () => void },
    ): Promise<FailureError | Identity> {
        const made = await folder.socket(socketName);
        if (made === undefined) {
            listener.stop();
            return foreign.of(`${this.state}: the socket was bound elsewhere`);
        }
        const there = await folder.at(this.socket());
        if (there === undefined || !same(there, made)) {
            await unbound(folder, listener, made);
            return foreign.of(`${this.state}: the socket was bound elsewhere`);
        }
        return made;
    }
}
