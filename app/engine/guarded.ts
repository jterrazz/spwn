import { busy, interrupted } from '@spwn/core/engine/engine/contract';
import { cancelledOperation } from '@spwn/core/engine/engine/contract/operations';
import { brick } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { withMaintenance } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { logging, watched } from './answering.ts';
import { aborted, within } from './bounded.ts';
import type { Bound } from './bounded.ts';
import { journaled, timed } from './ended.ts';
import type { Acts } from './ended.ts';
import { fetchCall, Fetches, knownCall } from './fetches.ts';
import { foreseen } from './foreseen.ts';
import { beaten, images, steps, turn, unnamed } from './held.ts';
import type { Holds, Key, Staged } from './held.ts';
import { labelOf, turning, waited, waitingFor } from './holder.ts';
import type { Lend } from './lent.ts';
import { Locks } from './locks.ts';
import type { Holder } from './locks.ts';
import { operated, operationsCalls } from './operations.ts';
import type { Operations } from './operations.ts';
import { beside, reads } from './reading.ts';
import type { ReadBound } from './reading.ts';
import { started } from './running.ts';
import { write } from './serve.ts';
import type { Logged } from './serve.ts';
import type { Spelled } from './spelled.ts';
import { alone } from './staged.ts';
import type { Asking, Work } from './staged.ts';

// value: what the guarded calls are handed: the calls, the log, what the engine does with every act that ended, the
// grace the journal is waited for, none waiting for it whole, and the keys each act takes, the lock table's own rows
// when none are handed.
export type Guards = Acts &
    Logged & {
        readonly bound?: Bound | undefined;
        readonly calls: readonly Handler[];
        readonly keyed?: Holds | undefined;
        // value: the registry an act that lasts is registered in; none registers nothing.
        readonly operations?: Operations | undefined;
        // value: the acts that take their keys one phase at a time; none takes every act's keys whole.
        readonly staged?: Staged | undefined;
        readonly read?: ReadBound | undefined;
        // value: the input of an act with its machine under its id; none reads it as it was typed.
        readonly spelled?: Spelled | undefined;
        readonly turn?: Bound | undefined;
    };

// value: an act that runs beside the turn: its label, from its name and the guests its keys name, what cancels it, and
// whether an end of the engine did.
type Running = { readonly cancel: () => void; cancelled: boolean; readonly label: string };

// value: the engine's turn, one key of its lock table, `Locks` (plan amendment 160, JUDGEMENT-2026-12-05 section 1.4):
// an act takes the keys it names, the turn exclusive unless it is narrowed out of it, and holds them to its own end.
// invariant: a call that waited the bound of its keys is refused `engine.busy`, by the name of the call that holds what
// it waits for and the moment it took it, and leaves its place at once: it never runs after, and holds back no call
// asked after it. With no bound, the keys are waited for whole.
// invariant: a table closed is taken by no call after: each is refused `engine.busy` in the words it was closed with.
// invariant: an act that runs beside the turn, narrowed out of it, is listed while it runs; a close cancels each, and
// each that then fails is refused `engine.interrupted` by its label and the words of the close, so its caller is
// answered, never left with an empty connection (plan amendments 162 and 170).
export class One {
    readonly #locks = new Locks();
    readonly #running = new Set<Running>();
    #closed: string | undefined;

    held(): boolean {
        return this.#locks.sole(turn) !== undefined;
    }

    close(why: string): void {
        this.#closed ??= why;
        for (const act of this.#running) {
            act.cancelled = true;
            act.cancel();
        }
    }

    running(): readonly string[] {
        return [...this.#running].map((act) => act.label).toSorted();
    }

    async alone<T>(work: () => Promise<T>, asking?: Asking): Promise<T> {
        return await this.under([{ name: turn, shared: false }], work, asking);
    }

    async under<T>(keys: readonly Key[], work: Work<T>, asking?: Asking): Promise<T> {
        const name = asking?.name ?? '';
        const holder = { label: labelOf(name, keys), name, since: asking?.now() ?? 0 };
        const taken = async (asked: readonly Key[], first: boolean): Promise<void> => {
            await this.#taken(asked, holder, {
                bound: asking?.turn,
                first,
                signal: asking?.signal,
                waits: asking?.waits,
            });
        };
        await taken(keys, false);
        let held = keys;
        // invariant: only the keys lent are let go, so no other call begins what this one is in the middle of. They
        // are taken again before any call that waits, since such a call may wait for the keys kept.
        const lend: Lend = async (lent, part) => {
            const away = keys.filter((key) => lent.some((one) => one.name === key.name));
            held = keys.filter((key) => !away.includes(key));
            this.#locks.free(away, holder);
            const ended = await part();
            // invariant: an act that holds the turn is in the middle of what it writes: it waits for its keys as long
            // as they are held, a close of the table included, so it always records what it did.
            await (turning(keys) ? this.#locks.asked(away, holder, true) : taken(away, true));
            held = keys;
            return ended;
        };
        try {
            const cancel = turning(keys) ? undefined : asking?.cancel;
            return await this.#ran(holder.label, cancel, async () => await work(lend));
        } finally {
            this.#locks.free(held, holder);
        }
    }

    // invariant: a wait an operation's cancel ends leaves its place and takes nothing, and is refused
    // `engine.cancelled-queued`, so a work cancelled while queued never runs.
    async #taken(
        keys: readonly Key[],
        holder: Holder,
        wait: {
            readonly bound: Bound | undefined;
            readonly first: boolean;
            readonly signal: AbortSignal | undefined;
            readonly waits: Asking['waits'];
        },
    ): Promise<void> {
        const { bound, first, signal } = wait;
        const asked = this.#locks.asked(keys, holder, first);
        if (this.#locks.waits(holder)) {
            wait.waits?.(waitingFor(this.#locks.blocking(keys)));
        }
        const waiting = signal === undefined ? asked : Promise.race([asked, aborted(signal)]);
        if (!(await within(waiting, bound))) {
            const blocking = this.#locks.blocking(keys);
            this.#locks.left(keys, holder);
            throw busy.of(waited(blocking, bound?.grace ?? 0));
        }
        if (signal?.aborted === true) {
            this.#locks.left(keys, holder);
            throw cancelledOperation.of(holder.name);
        }
        if (this.#closed !== undefined) {
            this.#locks.free(keys, holder);
            throw busy.of(this.#closed);
        }
    }

    async #ran<T>(
        label: string,
        cancel: (() => void) | undefined,
        work: () => Promise<T>,
    ): Promise<T> {
        if (cancel === undefined) {
            return await work();
        }
        const act: Running = { cancel, cancelled: false, label };
        this.#running.add(act);
        try {
            return await work();
        } catch (error) {
            throw act.cancelled ? interrupted.of(`${label}: ${this.#closed ?? ''}`) : error;
        } finally {
            this.#running.delete(act);
        }
    }

    // invariant: a call that may not wait takes every key it names at once, or nothing, and answers how to let go.
    tried(keys: readonly Key[], name: string, since = 0): (() => void) | undefined {
        const holder = { name, since };
        if (this.#closed !== undefined || !this.#locks.tried(keys, holder)) {
            return undefined;
        }
        return () => {
            this.#locks.free(keys, holder);
        };
    }

    // invariant: a read takes no turn: it runs beside the call that holds the engine, at once, and is refused
    // `engine.busy` only once the turn is closed, in the words it was closed with (plan amendment 160, L1a).
    async beside<T>(work: () => Promise<T>): Promise<T> {
        if (this.#closed !== undefined) {
            throw busy.of(this.#closed);
        }
        return await work();
    }
}

// value: the clock's beat of a machine, skipped while an act holds it (EXT-A1's lane, plan amendment 160).
export function beat(one: One, machine: string): (() => void) | undefined {
    return one.tried(beaten(machine), 'engine.beat');
}

// value: the engine taken by a work of its own beat: the turn and the images, or the turn alone for a work it names.
export function maintenance(context: Context, one: One, now: () => number = () => 0): Context {
    return withMaintenance(context, (work) => {
        const keys = work === undefined ? [turn, steps, images] : [turn, steps];
        return one.tried(
            keys.map((name) => ({ name, shared: false })),
            work ?? 'engine.beat',
            now(),
        );
    });
}

// invariant: an act declared to last is registered as an operation before it waits for its keys, and marked running
// once it holds them, a staged make once its claim took its id; every other act waits for its keys as it did.
function acted(
    handler: Handler,
    one: One,
    asked: Guards & { readonly fetches: Fetches },
    watching: Context,
): Handler {
    const { operations } = asked;
    const meta = handler.meta();
    if (meta.lasts !== 'operation' || operations === undefined) {
        return alone(handler, one, asked, false);
    }
    const keys = asked.keyed ?? unnamed;
    return operated(alone(started(handler), one, asked, true), {
        claims: asked.staged?.(meta.name) !== undefined,
        engine: watching,
        keys: (input) => keys(meta.name, input),
        registry: operations,
    });
}

// value: these calls also change state without a confirmation.
const journaledUnasked = new Set([
    'images.build',
    'images.update',
    'machines.create',
    'needs.fix',
    'upkeep.set',
    'vault.add',
    'vault.grant',
]);

// invariant: a watch and a follow answer beside the other calls, in a context that ends with the engine; a call marked
// `reads` answers beside them too, never waiting for the turn; every other call runs alone, to its end, and an act, a
// call that asks its word, is timed while it runs alone and handed with what it ended on. The journal keeps the acts the oracle's keeps, the calls that ask their word, and an image built
// and a machine made as they ended; a read never is a line. A call that fails is a line of the log, by its code
// alone.
export function guarded(one: One, watching: Context, asked: Guards): readonly Handler[] {
    const { ended, keep, operations } = asked;
    const clock = asked.clock ?? asked.now;
    const calls =
        operations === undefined ? asked.calls : [...asked.calls, ...operationsCalls(operations)];
    const answered: { all: readonly Handler[] } = { all: [] };
    const fetches = new Fetches({
        bound: asked.bound,
        engine: watching,
        registry: operations,
        show: () => answered.all.find((handler) => handler.meta().name === knownCall),
        update: () => answered.all.find((handler) => handler.meta().name === fetchCall),
    });
    answered.all = calls.map((handler) => {
        const meta = handler.meta();
        const writing = (meta.confirms || journaledUnasked.has(meta.name)) && keep !== undefined;
        const acting =
            writing || (meta.confirms && ended !== undefined)
                ? timed(handler, meta.confirms ? ended : undefined, clock)
                : handler;
        const answering =
            meta.watch || meta.follows
                ? logging(watched(handler, watching), asked)
                : logging(
                      reads(meta)
                          ? beside(acting, one, asked.read)
                          : foreseen(
                                acting,
                                acted(acting, one, { ...asked, fetches }, watching),
                                one,
                            ),
                      asked,
                  );
        return writing && keep !== undefined
            ? journaled(answering, {
                  bound: asked.bound,
                  keep,
                  lost: (name, { done, grace }) => {
                      write(asked.log, asked.now(), {
                          about: brick(meta),
                          says: `${name} ended, and its line of the journal was not kept${grace === undefined ? '' : ` within ${String(grace)} ms`}`,
                      });
                      asked.unwritten?.(name, done);
                  },
              })
            : answering;
    });
    return answered.all;
}
