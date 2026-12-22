import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { way } from '../domain/method.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { names } from '../domain/steps.ts';
import { heldUnlessAbsent, inventoryOf } from './held.ts';
import { outranked } from './later.ts';
import { read } from './reading.ts';
import type { Chosen, Handed } from './reading.ts';
import type { LeftCopy } from './receipts.ts';

type At = { readonly handed: Handed; readonly machine: Machine };

// invariant: a tool its manager already holds, of a plugin no record names, is nobody's that Spwn knows: it plans no
// step, no record is written for it, and it is said. apt and Homebrew are asked to install what they hold, and say so.
async function sightedOne(
    context: Context,
    machine: Machine,
    { method, name }: Pick<Chosen, 'method' | 'name'>,
): Promise<readonly LeftCopy[]> {
    const by = method === undefined ? '' : way(method);
    const asked = method === undefined ? [] : names(method);
    if (asked.length === 0 || providerOf(by)?.globals === undefined) {
        return [];
    }
    const holds = await heldUnlessAbsent(context, machine, by, async () => {
        const { installed } = await inventoryOf(context, machine, by);
        const his = method === undefined ? [] : await outranked(context, machine, { method, name });
        return his.length === 0 && asked.every(installed);
    });
    return holds ? asked.map((one) => ({ name: one, plugin: name, way: by, why: 'seen' })) : [];
}

type Known = { readonly brought?: ReadonlySet<string>; readonly records: readonly Install[] };

// value: the tools seen of the plugins read, those a record names left out, and those of a manager an earlier
// step of the same plan brings.
export async function sightedOf(
    context: Context,
    machine: Machine,
    chosen: readonly Chosen[],
    { brought, records }: Known,
): Promise<readonly LeftCopy[]> {
    const seen: LeftCopy[] = [];
    for (const one of chosen) {
        const comes = one.method !== undefined && brought?.has(way(one.method)) === true;
        if (!comes && !records.some((record) => record.plugin === one.name)) {
            seen.push(...(await sightedOne(context, machine, one)));
        }
    }
    return seen;
}

// value: what is said of the plugins a file names no longer and no record names, whose tools are seen: they stay. One
// that can no longer be read says nothing, and nothing is done with it.
export async function droppedOf(
    context: Context,
    { handed, machine }: At,
    records: readonly Install[],
    dropped: readonly string[],
): Promise<readonly LeftCopy[]> {
    const seen: LeftCopy[] = [];
    for (const name of dropped.filter((one) => !records.some((each) => each.plugin === one))) {
        const found = await read(context, handed, machine, { requiring: false, wanted: [name] })
            .then(async (chosen) => await sightedOf(context, machine, chosen, { records }))
            .catch(() => []);
        seen.push(...found);
    }
    return seen;
}
