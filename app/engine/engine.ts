import type { Held, Hold, Identity, Local, Peer, System } from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import { lock as lockName, socket as socketName } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { besideAgent } from './agent.ts';
import type { Agent } from './agent.ts';
import { beating } from './beating.ts';
import { endGrace, turnWait, within } from './bounded.ts';
import type { Acts } from './ended.ts';
import { forgotten } from './forgetting.ts';
import { guarded } from './guarded.ts';
import { holds } from './held.ts';
import type { Named } from './held.ts';
import { unheld, watched } from './holding.ts';
import { housing } from './housing.ts';
import { living } from './life.ts';
import { logged } from './log.ts';
import { marked } from './marked.ts';
import type { Marking } from './marked.ts';
import { foreign, held, socketBytes, unplaced } from './modes.ts';
import { letGo, setRight } from './opening.ts';
import { Operations, operationsCalls } from './operations.ts';
import type { Kept } from './operations.ts';
import { remembered } from './remembered.ts';
import type { Remember } from './remembered.ts';
import { write } from './serve.ts';
import type { Log } from './serve.ts';
import { signalledEnd } from './signalled.ts';
import { same, stale, unbound } from './unbound.ts';
import type { Bound } from './unbound.ts';

// value: the engine as the program runs it while it is open: the calls it answers and what it does with each act that
// ended (`Acts`), the home, the folders of its state and of its data, each empty when the home gives none, the stream
// whose end closes it, the system it opens, the agent it serves, the reader of a connection's peer, and its log.
export type Fields = Acts & {
    readonly agent?: Agent | undefined;
    // value: the engine's own beat of its jobs, ticked on the clock of the system it opens; none ticks nothing.
    readonly beats?: Parameters<typeof beating>[1];
    readonly calls: readonly Handler[];
    readonly data?: string | undefined;
    // value: what the parts let go as the engine ends; none lets go nothing.
    readonly end?: Parameters<typeof letGo>[0];
    // value: what gives back the rights of an administrator a child of a plan may have left when it was killed before
    // its end; none gives back nothing.
    readonly forget?: (() => Promise<void>) | undefined;
    // value: how long the engine waits, once it ends, for what it took to end, and an act for its line of the journal,
    // in milliseconds; none is `endGrace`.
    readonly grace?: number | undefined;
    // value: the stream the engine is held by, taken once it holds its place, so an engine refused before reads none.
    readonly held?: (() => Hold) | undefined;
    readonly home: string;
    readonly life?: Parameters<typeof living>[0];
    readonly log?: Log | undefined;
    // value: the core's names the lock table keys its acts by; none keeps every act on the turn.
    readonly named?: Named | undefined;
    readonly open?: Parameters<typeof setRight>[0];
    // value: the memory's store of the operations, which an engine reopened reads them back from; none keeps them for
    // the run alone.
    readonly operations?: Kept | undefined;
    // value: the user the peer of a connection to the engine or to the agent runs as, as the kernel says it; none
    // reads no peer, so neither answers any. The start reads it from the system it opened when none is given.
    readonly peer?: Peer | undefined;
    readonly remember?: Remember | undefined;
    readonly state: string;
    // value: the system the engine opens at its start, the composition root's to name: the real one in a shipped
    // program, never chosen at run time.
    readonly system?: System | undefined;
};

// value: the place the engine holds once its lock is taken: its folder, the system opened for it, and its lock.
type Place = { readonly folder: Held; readonly local: Local; readonly lock: Marking };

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
    // way, its parts let go. Before anything, it gives back once what `forget` gives back, and what that refuses refuses it. A socket
    // whose path reaches `socketBytes` refuses it before anything else, since no one could dial it. It opens
    // the system it is handed for its folder of state, which judges every folder from the home down and loads the door
    // from that folder alone; what refuses it ends the start as `foreign`, with the system's sentence. It holds that
    // folder by its descriptor and never moves into it: its socket is bound by a bare name in it, by the system. What
    // refused it is returned, for its face to tell.
    async run(context: Context): Promise<FailureError | undefined> {
        const { state, system } = this.fields;
        const kept = await forgotten(this.fields.forget);
        if (kept !== undefined) {
            return kept;
        }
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
            return await this.with({ peer: this.fields.peer ?? opened.local.peer }).taken(context, {
                folder,
                local: opened.local,
            });
        } finally {
            await folder.close();
        }
    }

    // invariant: the lock of the place is taken before anything at the socket's name is read, held while the socket
    // is bound, and let go once it is let go: a second engine is refused as `held` while the first holds it, with the
    // pid that one wrote in the lock, so no two engines ever judge, bind or let go of the socket at once. What a dead
    // engine marked is blanked once the lock is taken, so a refusal names the live holder's pid, or none before it
    // bound; a pid is named only while the system says a process of that number lives.
    private async taken(
        context: Context,
        place: { readonly folder: Held; readonly local: Local },
    ): Promise<FailureError | undefined> {
        const locked = await place.folder.lock(lockName);
        if ('busy' in locked) {
            const lives = /^[1-9]\d*$/u.test(locked.holder)
                ? await place.local.alive(Number(locked.holder))
                : false;
            return held.of(lives ? `${this.socket()}: pid ${locked.holder}` : this.socket());
        }
        if ('refused' in locked) {
            return foreign.of(`${this.state}: ${locked.refused}`);
        }
        try {
            const blanked = await locked.mark('');
            if (blanked !== undefined) {
                return unplaced.of(`${this.state}: ${blanked}`);
            }
            return await this.locked(context, { ...place, lock: locked });
        } finally {
            await locked.release();
        }
    }

    // invariant: the log is opened in its folder once the socket's place is clear, before the memory, and closed once
    // all it was handed is written.
    private async locked(context: Context, place: Place): Promise<FailureError | undefined> {
        const { folder, local } = place;
        const left = await stale(this.socket(), folder, local);
        if (left !== undefined) {
            return left;
        }
        const log = await logged(folder, this.fields.log);
        if (log instanceof FailureError) {
            return log;
        }
        try {
            return await this.with({ log }).housed(context, place);
        } finally {
            await log.closed();
        }
    }

    private async housed(context: Context, place: Place): Promise<FailureError | undefined> {
        const { folder, local } = place;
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
            return await this.served(context, place);
        } finally {
            await forget();
        }
    }

    // invariant: the socket is bound once the memory is open, and let go before it closes. Once the engine ends, what
    // it took is waited for no longer than its grace, then what its parts let go, within the same grace, counted on the system's own wait, and every answer it closed
    // with bytes waiting is handed whole to the system, or cut past its linger, before the run answers: the process
    // ends at once after, so an answer still being written would be cut. A signal ends the run the same way, as
    // `signalledEnd` says.
    private async served(context: Context, place: Place): Promise<FailureError | undefined> {
        const { folder, local } = place;
        const bound = await this.opened(folder, place.lock, local.pid);
        if ('refused' in bound) {
            return bound.refused;
        }
        const { calls, clock, ended, keep, peer } = this.fields;
        const log = this.fields.log ?? { write: () => undefined };
        const { now, uid: user } = local;
        const grace = { grace: this.fields.grace ?? endGrace, wait: local.wait };
        const lived = living(this.fields.life, context, { ...bound, folder, local });
        const ending = signalledEnd(local, lived.letGo, grace.grace);
        const holder = (this.fields.held ?? unheld)();
        const watching = watched(holder, lived.letGo);
        const beaten = beating(lived.watching, this.fields.beats, local, log);
        const operations = new Operations({ kept: this.fields.operations, now });
        await operations.opened((name) => {
            write(log, now(), { about: 'engine', says: `${name} was interrupted when Spwn stopped` });
        });
        try {
            await setRight(this.fields.open, lived.serving, { log, now, pid: local.pid });
            await besideAgent(lived.serving, folder, bound.listener, {
                ...lived.said,
                agent: this.fields.agent,
                bound: grace,
                calls: guarded(lived.one, lived.watching, {
                    bound: grace,
                    calls: [...calls, ...operationsCalls(operations)],
                    clock,
                    ended,
                    keep,
                    keyed: this.fields.named === undefined ? undefined : holds(this.fields.named),
                    log,
                    now,
                    operations,
                    turn: { ...grace, grace: turnWait },
                }),
                log,
                now,
                peer,
                user,
            });
        } finally {
            await ending(async () => {
                lived.letGo();
                await within(beaten, grace);
                await letGo(this.fields.end, context, { bound: grace, log, now });
                await unbound(folder, bound.listener, bound.made);
                await bound.listener.drained();
                await holder.release();
                await watching;
            });
        }
        return undefined;
    }

    // invariant: the pid is written in the lock once the socket is bound and kept, so a refused engine leaves none; a
    // pid that cannot be written unbinds the socket.
    async opened(folder: Held, lock: Marking, pid: number): Promise<Bound> {
        const bound = await this.bound(folder);
        if ('refused' in bound) {
            return bound;
        }
        const unmarked = await marked(lock, pid);
        if (unmarked !== undefined) {
            await unbound(folder, bound.listener, bound.made);
            return { refused: unplaced.of(`${this.state}: ${unmarked}`) };
        }
        return bound;
    }

    // invariant: the socket is bound on its bare name in the folder the engine works in, through the descriptor that
    // holds it, so no path is resolved at the bind, and made 0600 by the mask the system binds it under. The socket
    // read through the descriptor is the one bound, and its path still leads to it, or the engine is refused and
    // removes what it bound through the descriptor alone.
    async bound(folder: Held): Promise<Bound> {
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
