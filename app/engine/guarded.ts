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
import { beaten, given, held, turn } from './held.ts';
import type { Given, Key } from './held.ts';
import type { Acts } from './ended.ts';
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
        readonly held?: ((name: string, input: Given) => readonly Key[]) | undefined;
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

// value: what holds one key of the table: the call that holds it exclusive, or the calls that share it.
type Hands = { readonly shared: Holder[]; sole: Holder | undefined };

// value: a call waiting for its keys: the keys, who asks, and what lets it go once it holds them all.
type Waiter = {
    readonly grant: () => void;
    readonly holder: Holder;
    readonly keys: readonly Key[];
};

// value: the engine's lock table, the old turn one key of it (plan amendment 160, JUDGEMENT-2026-12-05 section 1.4): a
// call takes every key it names at once, in the order it asked, and holds them to its own end.
// invariant: a key is held exclusive by one call, or shared by any number; a call is let go only once every key it
// names is free for it and no call that asked before it still waits for one of them in a way it would cross, so a
// waiting exclusive is never overtaken and no call holds a key while it waits for another.
// invariant: a call that waited the bound of its keys is refused `engine.busy`, by the name of the call that holds what
// it waits for and the moment it took it, and keeps its place, so no call asked after it on those keys runs before the
// holder ended. With no bound, the keys are waited for whole.
// invariant: a table closed is taken by no call after: each is refused `engine.busy` in the words it was closed with.
export class One {
    readonly #keys = new Map<string, Hands>();
    #waiting: Waiter[] = [];
    #closed: string | undefined;

    held(): boolean {
        return this.#keys.get(turn)?.sole !== undefined;
    }

    close(why: string): void {
        this.#closed ??= why;
    }

    async alone<T>(work: () => Promise<T>, asking?: Asking): Promise<T> {
        return await this.under([{ name: turn, shared: false }], work, asking);
    }

    async under<T>(keys: readonly Key[], work: () => Promise<T>, asking?: Asking): Promise<T> {
        const holder = { name: asking?.name ?? '', since: asking?.now() ?? 0 };
        const { promise, resolve } = Promise.withResolvers<undefined>();
        const taken = promise.then(() => true);
        this.#waiting.push({ grant: () => { resolve(undefined); }, holder, keys });
        this.#let();
        if (!(await within(taken, asking?.turn))) {
            void taken.then(() => {
                this.#free(keys, holder);
            });
            throw busy.of(waited(this.#blocking(keys), asking?.turn?.grace ?? 0));
        }
        if (this.#closed !== undefined) {
            this.#free(keys, holder);
            throw busy.of(this.#closed);
        }
        try {
            return await work();
        } finally {
            this.#free(keys, holder);
        }
    }

    // invariant: a call that may not wait takes every key it names at once when each is free for it and no call waits
    // for one in a way it would cross, and answers how to let them go; otherwise it takes nothing.
    tried(keys: readonly Key[], name: string): (() => void) | undefined {
        if (this.#closed !== undefined || this.#waiting.some((one) => crosses(one.keys, keys))) {
            return undefined;
        }
        if (!keys.every((key) => this.#fits(key))) {
            return undefined;
        }
        const holder = { name, since: 0 };
        this.#take(keys, holder);
        return () => {
            this.#free(keys, holder);
        };
    }

    #fits(key: Key): boolean {
        const hands = this.#keys.get(key.name);
        if (hands === undefined) {
            return true;
        }
        return key.shared ? hands.sole === undefined : hands.sole === undefined && hands.shared.length === 0;
    }

    #take(keys: readonly Key[], holder: Holder): void {
        for (const key of keys) {
            const hands = this.#keys.get(key.name) ?? { shared: [], sole: undefined };
            if (key.shared) {
                hands.shared.push(holder);
            } else {
                hands.sole = holder;
            }
            this.#keys.set(key.name, hands);
        }
    }

    #free(keys: readonly Key[], holder: Holder): void {
        for (const key of keys) {
            const hands = this.#keys.get(key.name);
            if (hands === undefined) {
                continue;
            }
            if (key.shared) {
                hands.shared.splice(hands.shared.indexOf(holder), 1);
            } else if (hands.sole === holder) {
                hands.sole = undefined;
            }
            if (hands.sole === undefined && hands.shared.length === 0) {
                this.#keys.delete(key.name);
            }
        }
        this.#let();
    }

    // invariant: the waiting calls are let go in the order they asked, each once every key it names fits and no call
    // before it that still waits names one of them in a way it would cross.
    #let(): void {
        const still: Waiter[] = [];
        for (const one of this.#waiting) {
            const crossed = still.some((before) => crosses(before.keys, one.keys));
            if (!crossed && one.keys.every((key) => this.#fits(key))) {
                this.#take(one.keys, one.holder);
                one.grant();
            } else {
                still.push(one);
            }
        }
        this.#waiting = still;
    }

    // value: the call that holds a key named, exclusive first, for a refusal to name.
    #blocking(keys: readonly Key[]): Holder | undefined {
        for (const key of keys) {
            const hands = this.#keys.get(key.name);
            const holder = hands?.sole ?? (key.shared ? undefined : hands?.shared[0]);
            if (holder !== undefined) {
                return holder;
            }
        }
        return undefined;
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

// invariant: the clock's beat of a machine takes that machine's guest and the turn shared, and never waits: while an
// act holds either, or waits for one exclusive, the beat is skipped and answers nothing to let go (EXT-A1's lane,
// plan amendment 160).
export function beat(one: One, machine: string): (() => void) | undefined {
    return one.tried(beaten(machine), 'engine.beat');
}

// invariant: two calls cross when they name one key and either takes it exclusive.
function crosses(before: readonly Key[], after: readonly Key[]): boolean {
    return before.some((one) =>
        after.some((other) => one.name === other.name && !(one.shared && other.shared)),
    );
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
    const name = handler.meta().name;
    const asking = { name, now: asked.now, turn: asked.turn };
    const keys = asked.held ?? held;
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
                : logging(reads(meta) ? beside(acting, one) : alone(acting, one, asked), asked);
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
