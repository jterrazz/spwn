import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

// value: says that acts begin, by their names, and answers what says that they ended.
export type Begins = (acts: readonly string[]) => () => void;

const begins = Symbol('acts begin');

function supplied(held: unknown): held is Begins {
    return typeof held === 'function';
}

export function withBegins(context: Context, said: Begins): Context {
    return withValue(context, begins, said);
}

// invariant: a work of the engine's own that no call asked, such as one of the night, says the acts it does as a call of
// them would, however it ends: what stands on them is then read again. One that found nothing to do says none, since a
// beat runs every minute.
export async function doing<T>(
    context: Context,
    acts: readonly string[],
    work: () => Promise<T>,
): Promise<T> {
    const held = value(context, begins);
    const ended = supplied(held) ? held(acts) : undefined;
    try {
        return await work();
    } finally {
        ended?.();
    }
}
