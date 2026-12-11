import { busy } from '@spwn/core/engine/engine/contract';
import { brick } from '@spwn/core/kernel/call/call';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { kept } from '@spwn/core/kernel/secret/screen';

import { within } from './bounded.ts';
import type { Bound } from './bounded.ts';
import { journaled, timed } from './ended.ts';
import type { Acts } from './ended.ts';
import { beaten, given, turn, unnamed } from './held.ts';
import type { Holds, Key } from './held.ts';
import { Locks } from './locks.ts';
import type { Holder } from './locks.ts';
import { operated, started } from './operations.ts';
import type { Operations } from './operations.ts';
import { closedOn, write } from './serve.ts';
import type { Logged } from './serve.ts';
import { stamped } from './stamped.ts';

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
        readonly turn?: Bound | undefined;
    };

// value: the call that asks for the turn: its name, the clock its moment is read on, and how long it waits.
type Asking = {
    readonly name: string;
    readonly now: () => number;
    readonly turn: Bound | undefined;
};

// value: the engine's turn, one key of its lock table, `Locks` (plan amendment 160, JUDGEMENT-2026-12-05 section 1.4):
// an act takes the keys it names, the turn exclusive unless it is narrowed out of it, and holds them to its own end.
// invariant: a call that waited the bound of its keys is refused `engine.busy`, by the name of the call that holds what
// it waits for and the moment it took it, and keeps its place, so no call asked after it on those keys runs before the
// holder ended. With no bound, the keys are waited for whole.
// invariant: a table closed is taken by no call after: each is refused `engine.busy` in the words it was closed with.
export class One {
    readonly #locks = new Locks();
    #closed: string | undefined;

    held(): boolean {
        return this.#locks.sole(turn) !== undefined;
    }

    close(why: string): void {
        this.#closed ??= why;
    }

    async alone<T>(work: () => Promise<T>, asking?: Asking): Promise<T> {
        return await this.under([{ name: turn, shared: false }], work, asking);
    }

    async under<T>(keys: readonly Key[], work: () => Promise<T>, asking?: Asking): Promise<T> {
        const holder = { name: asking?.name ?? '', since: asking?.now() ?? 0 };
        const taken = this.#locks.asked(keys, holder);
        if (!(await within(taken, asking?.turn))) {
            const blocking = this.#locks.blocking(keys);
            this.#locks.left(keys, holder);
            throw busy.of(waited(blocking, asking?.turn?.grace ?? 0));
        }
        if (this.#closed !== undefined) {
            this.#locks.free(keys, holder);
            throw busy.of(this.#closed);
        }
        try {
            return await work();
        } finally {
            this.#locks.free(keys, holder);
        }
    }

    // invariant: a call that may not wait takes every key it names at once, or nothing, and answers how to let go.
    tried(keys: readonly Key[], name: string): (() => void) | undefined {
        const holder = { name, since: 0 };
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

function waited(holder: Holder | undefined, grace: number): string {
    const held =
        holder === undefined
            ? 'another call holds the engine'
            : `${holder.name} holds the engine since ${stamped(holder.since)}`;
    return `${held}, and this call waited ${String(grace)} ms for it`;
}

// invariant: a call that fails is a line of the log, said under the noun of its call, by its code alone, never its
// input.
function logging(handler: Handler, logged: Logged): Handler {
    return {
        invoke: async (context, input, each) => {
            try {
                return await handler.invoke(context, input, each);
            } catch (error) {
                const meta = handler.meta();
                write(logged.log, logged.now(), {
                    about: brick(meta),
                    says: `${meta.name} refused: ${kept(from(error).mode.code)}`,
                });
                throw error;
            }
        },
        meta: () => handler.meta(),
    };
}

// invariant: an act takes the keys the lock table names for it, from its input, before it runs.
function alone(handler: Handler, one: One, asked: Guards): Handler {
    const { name } = handler.meta();
    const asking = { name, now: asked.now, turn: asked.turn };
    const keys = asked.keyed ?? unnamed;
    return {
        invoke: async (context, input, each) =>
            await one.under(
                keys(name, given(input)),
                async () => await handler.invoke(context, input, each),
                asking,
            ),
        meta: () => handler.meta(),
    };
}

// invariant: an act declared to last is registered as an operation before it waits for its keys, and marked running
// once it holds them; every other act waits for its keys as it did.
function acted(handler: Handler, one: One, asked: Guards, watching: Context): Handler {
    const { operations } = asked;
    const meta = handler.meta();
    if (meta.lasts !== 'operation' || operations === undefined) {
        return alone(handler, one, asked);
    }
    const keys = asked.keyed ?? unnamed;
    return operated(alone(started(handler), one, asked), {
        engine: watching,
        keys: (input) => keys(meta.name, input),
        registry: operations,
    });
}

// invariant: a call marked `reads` acts on nothing, asks no word and answers no plan, as `metaOf` derives the three.
function reads(meta: Meta): boolean {
    return !meta.acts && !meta.confirms && !meta.plans;
}

function beside(handler: Handler, one: One): Handler {
    return {
        invoke: async (context, input, each) =>
            await one.beside(async () => await handler.invoke(context, input, each)),
        meta: () => handler.meta(),
    };
}

// invariant: a watch and a follow answer in a context that ends when the engine ends, so they never hold it open.
function watched(handler: Handler, watching: Context): Handler {
    return {
        invoke: async (context, input, each) => {
            const [asking, stop] = withCancel(context);
            const unwatch = closedOn(watching, stop);
            try {
                return await handler.invoke(asking, input, each);
            } finally {
                unwatch();
                stop();
            }
        },
        meta: () => handler.meta(),
    };
}

// value: the calls that ask no word and are journaled all the same, an image built and a machine made (plan amendment
// 108 (d)); every other call that asks none, the engine's beat among them, is no line (amendment 109).
const journaledUnasked = new Set(['images.build', 'machines.create']);

// invariant: a watch and a follow answer beside the other calls, in a context that ends with the engine; a call marked
// `reads` answers beside them too, never waiting for the turn; every other call runs alone, to its end, and an act, a
// call that asks its word, is timed while it runs alone and handed with what it ended on. The journal keeps the acts the oracle's keeps, the calls that ask their word, and an image built
// and a machine made as they ended; a read never is a line. A call that fails is a line of the log, by its code
// alone.
export function guarded(one: One, watching: Context, asked: Guards): readonly Handler[] {
    const { ended, keep } = asked;
    const clock = asked.clock ?? asked.now;
    return asked.calls.map((handler) => {
        const meta = handler.meta();
        const acting =
            meta.confirms && ended !== undefined ? timed(handler, ended, clock) : handler;
        const answering =
            meta.watch || meta.follows
                ? logging(watched(handler, watching), asked)
                : logging(
                      reads(meta) ? beside(acting, one) : acted(acting, one, asked, watching),
                      asked,
                  );
        return (meta.confirms || journaledUnasked.has(meta.name)) && keep !== undefined
            ? journaled(answering, {
                  bound: asked.bound,
                  keep,
                  late: (name, grace) => {
                      write(asked.log, asked.now(), {
                          about: brick(meta),
                          says: `${name} ended, and its line of the journal was not kept within ${String(grace)} ms`,
                      });
                  },
              })
            : answering;
    });
}
