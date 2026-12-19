import type { Context } from '../../../../kernel/confirmation/context.ts';

// value: how long the count of what one machine needs is kept for the tree before it is read again: the checks it
// runs ask the network (`gh api user` among them), and every face asks the tree, the window after each act it answers.
export const countKept = 60_000;

type Count = (context: Context, machine: string) => Promise<number>;

// invariant: the tree reads what one machine needs at most once a minute, by the clock of the engine: a read asked
// while one runs waits on it, a count read is kept for its minute, and a read that fails is kept for no time at all.
export function kept(count: Count, now: () => Date): Count {
    const held = new Map<string, { readonly at: number; readonly read: Promise<number> }>();
    return async (context, machine) => {
        const at = now().getTime();
        const one = held.get(machine);
        if (one !== undefined && at - one.at < countKept) {
            return await one.read;
        }
        const read = count(context, machine);
        held.set(machine, { at, read });
        try {
            return await read;
        } catch (error) {
            if (held.get(machine)?.read === read) {
                held.delete(machine);
            }
            throw error;
        }
    };
}
