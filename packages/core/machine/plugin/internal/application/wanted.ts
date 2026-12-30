import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { PlanSources } from './access.ts';
import type { Selection } from './named.ts';
import type { Chosen } from './plan.ts';
import { read } from './reading.ts';
import type { Beside } from './whole.ts';

export type Wanted = Selection & { readonly beside?: Beside | undefined };

// value: the plugins an install asks, and those the other key of its file installs next, read when they are asked.
export async function chosenOf(
    context: Context,
    handed: PlanSources,
    machine: Machine,
    given: Wanted,
): Promise<{
    readonly chosen: readonly Chosen[];
    readonly later: () => Promise<readonly Chosen[]>;
}> {
    const readOf = async (wanted: readonly string[]): Promise<readonly Chosen[]> =>
        await read(context, handed, machine, {
            policies: given.policies,
            requiring: true,
            wanted,
        });
    return {
        chosen: await readOf(given.wanted),
        later: async () => {
            const beside = await given.beside?.();
            return await readOf(beside?.after ?? []);
        },
    };
}
