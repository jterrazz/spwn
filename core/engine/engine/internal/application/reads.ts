import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Fleet, Sized } from './spaces.ts';

// invariant: a machine is stopped, or holds a size, only when the space says so; a space that cannot say, or refuses,
// leaves every read of it as it was: a machine that runs, holding none.
export function readsOf(fleet: () => Fleet): {
    readonly sized: (context: Context, machine: string) => Promise<Sized>;
    readonly stopped: (context: Context, machine: string) => Promise<boolean>;
} {
    return {
        sized: async (context, machine) =>
            await (fleet().sized?.(context, machine) ?? Promise.resolve({})).catch(() => ({})),
        stopped: async (context, machine) =>
            await (fleet().stopped?.(context, machine) ?? Promise.resolve(false)).catch(
                () => false,
            ),
    };
}
