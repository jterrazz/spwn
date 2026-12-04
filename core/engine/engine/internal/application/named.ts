import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Fleet } from './spaces.ts';

// value: the machines as the tree and every other reader name them, read from the fleet the space settled: the names
// the tree lists, and the names themselves; none where it gives none.
export function namedOf(fleet: () => Fleet): {
    readonly listed: (context: Context) => Promise<readonly string[]>;
    readonly machines: (context: Context) => Promise<readonly string[]>;
} {
    return {
        listed: async (context) =>
            await ((fleet().listed ?? fleet().names)?.(context) ?? Promise.resolve([])),
        machines: async (context) => await (fleet().names?.(context) ?? Promise.resolve([])),
    };
}
