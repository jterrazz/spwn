import type { Context } from '@spwn/core/extension';

import type { Bound } from '../../application/gateway/bound.ts';

// value: how long `du` may take to size one cache before it is named too slow, in milliseconds.
export const sizing = 30_000;

// value: a bound of so many milliseconds of this host's clock: the context ends when it passes, or when the one it
// bounds ends.
export function within(milliseconds: number): Bound {
    return (context: Context) => {
        const timer = AbortSignal.timeout(milliseconds);
        const bounded: Context = {
            signal: AbortSignal.any([context.signal, timer]),
            values: context.values,
        };
        return [bounded, () => timer.aborted];
    };
}
