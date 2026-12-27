import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { reading } from './archive.ts';
import { exactly } from './exact.ts';

// value: the version a manager holds each name at now, and what a plan says of the sources that were not asked.
type Afresh = { readonly held: ReadonlyMap<string, string>; readonly stale: readonly string[] };

// value: what a manager holds each name at now, read as a plan reads it: apt from an archive of its own (`reading`).
export async function afresh(
    context: Context,
    machine: Machine,
    of: { readonly plugin: string; readonly way: string },
    names: readonly string[],
): Promise<Afresh> {
    return await reading(context, machine, async (lists) => {
        const held = await exactly(context, machine, { ...of, lists }, names);
        return { held, stale: await lists.stale() };
    });
}
