import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { way } from '../domain/method.ts';
import { providerOf, sameName } from '../domain/providers/registry.ts';
import { same } from '../domain/record.ts';
import { names } from '../domain/steps.ts';
import { heldUnlessAbsent, inventoryOf } from './held.ts';
import { outranked } from './later.ts';
import { read } from './reading.ts';
import type { Chosen, Handed } from './reading.ts';
import { whyLeft } from './receipts.ts';
import type { LeftCopy } from './receipts.ts';
import { holderAmong } from './sharing.ts';

type At = { readonly handed: Handed; readonly machine: Machine };

type Known = { readonly brought?: ReadonlySet<string>; readonly records: readonly Install[] };

// value: why a tool that is there is not Spwn's: no record names it, or its receipt no longer says so. None when it is
// Spwn's, by the receipt of its own plugin or of any other, and when only a person can say.
async function strange(
    context: Context,
    machine: Machine,
    records: readonly Install[],
    { name, plugin, way: by }: Omit<LeftCopy, 'why'>,
): Promise<LeftCopy['why'] | undefined> {
    const at = records.find((one) => one.plugin === plugin && one.way === by);
    const own = at?.names.find((one) => sameName(by, one, name));
    const why =
        at === undefined || own === undefined ? 'seen' : await whyLeft(context, machine, at, own);
    if (why === undefined || why === 'unsure') {
        return undefined;
    }
    const holder = await holderAmong(context, machine, records, { name, plugin, way: by });
    return holder === undefined ? why : undefined;
}

// invariant: a tool its manager already holds is planned only when Spwn installed it, for this plugin or for any other:
// every other one plans no step, no record is written for it, and it is said. A record that holds this very plugin as it
// stands is not asked again: its plan installs only what is missing. apt and Homebrew are asked to install what they
// hold, and say so.
async function sightedOne(
    context: Context,
    machine: Machine,
    { method, name, runs, source }: Pick<Chosen, 'method' | 'name' | 'runs' | 'source'>,
    records: readonly Install[],
): Promise<readonly LeftCopy[]> {
    const by = method === undefined ? '' : way(method);
    const asked = method === undefined ? [] : names(method);
    const settled = records.some((one) => one.plugin === name && same(one, { runs, source }));
    if (settled || asked.length === 0 || providerOf(by)?.globals === undefined) {
        return [];
    }
    const holds = await heldUnlessAbsent(context, machine, by, async () => {
        const { installed } = await inventoryOf(context, machine, by);
        const his = method === undefined ? [] : await outranked(context, machine, { method, name });
        return his.length === 0 && asked.every(installed);
    });
    const seen: LeftCopy[] = [];
    for (const tool of holds ? asked : []) {
        const copy = { name: tool, plugin: name, way: by };
        const why = await strange(context, machine, records, copy);
        seen.push(...(why === undefined ? [] : [{ ...copy, why }]));
    }
    return seen;
}

// value: the tools seen of the plugins read, but those of a manager an earlier step of the same plan brings.
export async function sightedOf(
    context: Context,
    machine: Machine,
    chosen: readonly Chosen[],
    { brought, records }: Known,
): Promise<readonly LeftCopy[]> {
    const seen: LeftCopy[] = [];
    for (const one of chosen) {
        if (one.method === undefined || brought?.has(way(one.method)) !== true) {
            seen.push(...(await sightedOne(context, machine, one, records)));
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
