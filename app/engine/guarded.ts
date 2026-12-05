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
import { closedOn, write } from './serve.ts';
import type { Logged } from './serve.ts';
import { stamped } from './stamped.ts';

// value: what the guarded calls are handed: the calls, the log, what the engine does with every act that ended, and
// the grace the journal is waited for, none waiting for it whole.
export type Guards = Acts &
    Logged & {
        readonly bound?: Bound | undefined;
        readonly calls: readonly Handler[];
        readonly turn?: Bound | undefined;
    };

// value: the call that holds the engine's turn, and the moment it took it.
type Holder = { readonly name: string; readonly since: number };

// value: the call that asks for the turn: its name, the clock its moment is read on, and how long it waits.
type Asking = {
    readonly name: string;
    readonly now: () => number;
    readonly turn: Bound | undefined;
};

// value: the engine's one turn: a call runs alone once every call that took it before has ended, and holds it to its
// own end.
// invariant: a call that waited the bound of its turn is refused `engine.busy`, by the name of the call that holds the
// engine and the moment it took it, and keeps its place in the turn, so no call asked after it runs before the holder
// ended. With no bound, the turn is waited for whole.
// invariant: a turn closed is taken by no call after: each is refused `engine.busy` in the words it was closed with.
export class One {
    #tail: Promise<void> = Promise.resolve();
    #holder: Holder | undefined;
    #closed: string | undefined;

    held(): boolean {
        return this.#holder !== undefined;
    }

    close(why: string): void {
        this.#closed ??= why;
    }

    async alone<T>(work: () => Promise<T>, asking?: Asking): Promise<T> {
        const before = this.#tail;
        const { promise, resolve } = Promise.withResolvers<undefined>();
        this.#tail = both(before, promise);
        if (!(await within(before, asking?.turn))) {
            resolve(undefined);
            throw busy.of(waited(this.#holder, asking?.turn?.grace ?? 0));
        }
        if (this.#closed !== undefined) {
            resolve(undefined);
            throw busy.of(this.#closed);
        }
        this.#holder = { name: asking?.name ?? '', since: asking?.now() ?? 0 };
        try {
            return await work();
        } finally {
            this.#holder = undefined;
            resolve(undefined);
        }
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

async function both(before: Promise<void>, own: Promise<undefined>): Promise<void> {
    await before;
    await own;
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

function alone(handler: Handler, one: One, asked: Guards): Handler {
    const asking = { name: handler.meta().name, now: asked.now, turn: asked.turn };
    return {
        invoke: async (context, input, each) =>
            await one.alone(async () => await handler.invoke(context, input, each), asking),
        meta: () => handler.meta(),
    };
}

// invariant: a call is a read when its declaration is marked `reads`: it acts on nothing, asks no word and answers no
// plan, as composition derives the three from the mark (`metaOf`, `core/kernel/call/meta.ts`).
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
                      reads(meta) ? beside(acting, one) : alone(acting, one, asked),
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
