import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { followedPolicies } from './followed.ts';
import { recorded, recordNamed, sourcedNames } from './naming.ts';
import { read } from './reading.ts';
import type { Handed } from './reading.ts';
import type { LeftCopy } from './receipts.ts';
import { sightedOf } from './sighted.ts';

type At = { readonly handed: Handed; readonly machine: Machine };

// value: the tools seen of the plugins the file the machine follows names, none for a machine that follows no file.
export async function sightedHere(
    context: Context,
    { handed, machine }: At,
    records: readonly Install[],
): Promise<readonly LeftCopy[]> {
    const policies = await followedPolicies(context, handed, machine);
    const wanted = (await policies?.files?.()) ?? [];
    if (wanted.length === 0) {
        return [];
    }
    const chosen = await read(context, handed, machine, { policies, requiring: true, wanted });
    return await sightedOf(context, machine, chosen, { records });
}

// invariant: a name a person typed is a recorded plugin, or one whose tool is seen on the machine, which is left. Any
// other is refused as not installed.
export async function typedOf(
    context: Context,
    { handed, machine }: At,
    records: readonly Install[],
    typed: readonly string[],
): Promise<{ readonly named: readonly string[]; readonly seen: readonly LeftCopy[] }> {
    const named = recordNamed(records, typed);
    const others = named.filter((name) => !records.some((record) => record.plugin === name));
    if (others.length === 0) {
        return { named, seen: [] };
    }
    const wanted = await sourcedNames(context, handed.library, others.join(' '));
    const policies = await followedPolicies(context, handed, machine);
    const chosen = await read(context, handed, machine, {
        policies,
        requiring: false,
        wanted,
    }).catch(() => []);
    const seen = await sightedOf(context, machine, chosen, { records });
    recorded(
        [...records, ...seen],
        named.map((name) => {
            const at = others.indexOf(name);
            return at !== -1 && seen.some((one) => one.plugin === wanted[at])
                ? (wanted[at] ?? name)
                : name;
        }),
    );
    return { named: named.filter((name) => !others.includes(name)), seen };
}
