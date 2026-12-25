import { readTimeout } from '@spwn/core/engine/engine/contract';
import { planning } from '@spwn/core/engine/engine/contract/planning';
import { thisMac } from '@spwn/core/extension';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import { counting } from '@spwn/core/kernel/confirmation/counting';

import { within } from './bounded.ts';
import type { Bound } from './bounded.ts';
import { given, word } from './held.ts';

// value: the bound of a read, the one of a read that plans a file on a guest, none giving it the same, and the id a
// machine named so is known by, none reading a name as it is typed.
export type ReadBound = Bound & {
    readonly guest?: number;
    readonly idOf?: ((name: string) => string) | undefined;
};

// invariant: only a read that plans a whole Machinefile on a guest has the longer bound: every other read, and a plan
// of this Mac, however its name is typed, keeps the ordinary one.
function graceOf(name: string, input: string, bound: ReadBound): number {
    const machine = planning.has(name) ? word(given(input), 'machine') : '';
    const { idOf = String } = bound;
    return machine === '' || idOf(machine) === idOf(thisMac)
        ? bound.grace
        : (bound.guest ?? bound.grace);
}

// invariant: a call marked `reads` acts on nothing, asks no word and answers no plan, as `metaOf` derives the three.
export function reads(meta: Meta): boolean {
    return !meta.acts && !meta.confirms && !meta.plans;
}

// invariant: a read that could not finish ends with why, never with what its parts made of it: a key refused, or a file
// said valid that no plan read.
async function ended<T>(work: Promise<T>, unfinished: () => Error | undefined): Promise<T> {
    await Promise.allSettled([work]);
    const why = unfinished();
    if (why !== undefined) {
        throw why;
    }
    return await work;
}

// invariant: a read runs beside the call that holds the engine, and one that passes its bound is cancelled and refused
// `engine.read-timeout` by its name, its bound and what it was waiting for.
export function beside(
    handler: Handler,
    one: { readonly beside: <T>(work: () => Promise<T>) => Promise<T> },
    bound: ReadBound | undefined,
): Handler {
    return {
        invoke: async (context, input, each) =>
            await one.beside(async () => {
                if (bound === undefined) {
                    return await handler.invoke(context, input, each);
                }
                const grace = graceOf(handler.meta().name, input, bound);
                const [counted, waits, unfinished] = counting(context);
                const [asking, cancel] = withCancel(counted);
                const work = ended(handler.invoke(asking, input, each), unfinished);
                if (!(await within(work, { ...bound, grace }))) {
                    const waitsFor = waits();
                    cancel();
                    throw readTimeout.of(
                        `${handler.meta().name} after ${String(grace)} ms${waitsFor === '' ? '' : `: ${waitsFor}`}`,
                    );
                }
                return await work;
            }),
        meta: () => handler.meta(),
    };
}
