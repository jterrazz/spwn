import type { Call, Each } from '../../extension/command.ts';
import type { Extension } from '../../extension/extension.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { asReading, withCancel } from '../../kernel/confirmation/context.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { held } from '../../kernel/failure/failure.ts';
import type { Open } from './calls.ts';
import { lent } from './lent.ts';
import { noMachine } from './modes.ts';
import { scoped } from './scoped.ts';
import { split, unnamed } from './selector.ts';

// value: what a read is made of every machine with: the names of the machines of this Mac, This Mac among them, and a
// timer, which answers how it is dropped.
export type Fans = {
    readonly after: (ms: number, done: () => void) => () => void;
    readonly names: (context: Context) => Promise<readonly string[]>;
};

// value: how long a guest is given to answer its first word, and a machine its whole read, in milliseconds: the second
// leaves a read that waited for a silent guest the time to say so itself, with all else it knows.
const answering = 5000;
const waited = 12_000;

async function within<Out>(
    context: Context,
    after: Fans['after'],
    read: (context: Context) => Promise<Out>,
): Promise<Out> {
    const [bounded, cancel] = withCancel(asReading(context, answering));
    const { promise: late, reject } = Promise.withResolvers<never>();
    const drop = after(waited, () => {
        reject(new Error(`it did not answer within ${String(waited / 1000)} seconds`));
    });
    try {
        return await Promise.race([read(bounded), late]);
    } finally {
        drop();
        cancel();
    }
}

function wordsOf(error: unknown): string {
    return held(error)?.mode.when ?? (error instanceof Error ? error.message : String(error));
}

// invariant: every machine is read at once, each within its own time, and one that cannot be read is said in words and
// hides no other; one deleted since the names were read is none.
export function everyOf(e: Extension, open: Open, { after, names }: Fans): Each {
    return async (context, read) => {
        const machines = await names(context);
        const found = await Promise.all(
            machines.map(async (machine) => {
                try {
                    const answer = await within(
                        context,
                        after,
                        async (on) =>
                            await lent(
                                e.name,
                                scoped(e, await open(on, machine)),
                                async (own) => await read(on, own),
                            ),
                    );
                    return [{ answer, machine }];
                } catch (error) {
                    return held(error)?.mode.code === noMachine.code
                        ? []
                        : [{ failure: wordsOf(error), machine }];
                }
            }),
        );
        return found.flat();
    };
}

// value: a call as it answers for one machine, and for every machine when it fans and is asked of none.
export function fanning(
    e: Extension,
    { fanned }: Call,
    one: {
        readonly handler: Handler;
        readonly fans: Fans | undefined;
        readonly open: Open | undefined;
    },
): Handler {
    const { fans, handler, open } = one;
    if (fanned === undefined || fans === undefined || open === undefined) {
        return handler;
    }
    const every = fanned(everyOf(e, open, fans));
    return {
        invoke: async (context, raw, each) => {
            if (!unnamed(raw)) {
                return await handler.invoke(context, raw, each);
            }
            const [, rest] = split(handler.meta().name, raw);
            return await every.invoke(context, rest);
        },
        meta: () => handler.meta(),
    };
}
