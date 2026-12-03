import { brick } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { kept } from '@spwn/core/kernel/secret/screen';

import type { Bound } from './bounded.ts';
import { journaled, timed } from './ended.ts';
import type { Acts } from './ended.ts';
import { closedOn, write } from './serve.ts';
import type { Logged } from './serve.ts';

// value: what the guarded calls are handed: the calls, the log, what the engine does with every act that ended, and
// the grace the journal is waited for, none waiting for it whole.
export type Guards = Acts &
    Logged & { readonly bound?: Bound | undefined; readonly calls: readonly Handler[] };

// value: the engine's one turn: a call runs alone once every call that took it before has ended, and holds it to its
// own end.
export class One {
    #tail: Promise<void> = Promise.resolve();
    #held = false;

    held(): boolean {
        return this.#held;
    }

    async alone<T>(work: () => Promise<T>): Promise<T> {
        const before = this.#tail;
        const { promise, resolve } = Promise.withResolvers<undefined>();
        this.#tail = promise;
        await before;
        this.#held = true;
        try {
            return await work();
        } finally {
            this.#held = false;
            resolve(undefined);
        }
    }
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

function alone(handler: Handler, one: One): Handler {
    return {
        invoke: async (context, input, each) =>
            await one.alone(async () => await handler.invoke(context, input, each)),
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

// invariant: a watch and a follow answer beside the other calls, in a context that ends with the engine; every other
// call runs alone, to its end, and an act, a call that asks its word, is timed while it runs alone and handed with
// what it ended on, then journaled. A call that fails is a line of the log, by its code alone.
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
                : logging(alone(acting, one), asked);
        return meta.confirms && keep !== undefined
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
