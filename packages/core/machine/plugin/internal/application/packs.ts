import { documentsOf, recording, recordOf } from '../../../../extension/filed.ts';
import type { Prepared } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { pasted } from '../../../../kernel/step/pasted.ts';
import { noPack } from '../../contract/modes.ts';
import type { Handed } from './access.ts';
import { prepare } from './key.ts';
import type { Asked } from './key.ts';
import { entriesIn, policiesOf } from './pins.ts';
import type { Policies } from './resolving.ts';

// value: the two keys of a Machinefile this brick gives, by their names.
export const pluginsKey = 'plugins';
export const packsKey = 'packs';

// value: a document of `packs` names no item: its record keeps the plugins its packs held.
export function none(): readonly string[] {
    return [];
}

// value: the plugins a document of either key of this brick names, or the record of `packs` keeps; none for none.
export function recordedPlugins(raw: string | undefined): readonly string[] {
    return entriesIn(raw).map((one) => one.name);
}

// value: the names the file a plan is read in gives under one key of this brick; none when it is planned alone.
function namesUnder(context: Context, key: string): readonly string[] {
    return recordedPlugins(documentsOf(context).get(key));
}

// value: the plugins of the packs named, each pack read from the Library in the order named, each plugin once, in the
// order its first pack names it.
export async function packed(
    context: Context,
    handed: Pick<Handed, 'library'>,
    packs: readonly string[],
): Promise<readonly string[]> {
    const plugins: string[] = [];
    for (const name of packs) {
        const named = await handed.library.pack(context, name);
        if (named === undefined) {
            throw noPack.of(name);
        }
        plugins.push(...named.filter((one) => !plugins.includes(one)));
    }
    return plugins;
}

// value: the entries of a document of `plugins`, as the file writes them, each by its plugin; none for none.
function listed(raw: string | undefined): readonly (readonly [name: string, entry: unknown])[] {
    const read: unknown = raw === undefined || raw === '' ? [] : JSON.parse(raw);
    const entries: readonly unknown[] = Array.isArray(read) ? read : [];
    return entriesIn(raw).map(({ name }, at) => [name, entries[at]]);
}

// value: what a key of this brick left on the machine: the plugins its record keeps and the file names no longer, those
// the file still names under either key, those the other key's record takes back, and the policy of the file.
type Leaving = {
    readonly named: () => Promise<readonly string[]>;
    readonly policies: Policies;
    readonly stays: readonly string[];
    readonly theirs?: readonly string[];
};

// invariant: what stays once its line left the file is said in one quiet sentence, of the plugins an apply asked to take
// back would take now and of no other. It is no need: the night says nothing of it, and where it cannot be read nothing
// is said and the plan stands.
async function staying(
    context: Context,
    handed: Handed,
    machine: Machine,
    { named, policies, stays, theirs = [] }: Leaving,
): Promise<readonly string[]> {
    if (stays.length === 0 || isWithheld(context)) {
        return [];
    }
    let left: readonly string[];
    try {
        const after = await named();
        const asked = { after, gone: stays, policies, theirs, wanted: undefined };
        const { plan } = await prepare(context, handed, machine, asked);
        left = plan.removes.map((one) => one.item);
    } catch {
        return [];
    }
    if (left.length === 0) {
        return [];
    }
    const [verb, them] = left.length > 1 ? ['stay', 'them'] : ['stays', 'it'];
    return [
        `${left.join(', ')} ${verb} installed, though the file no longer names ${them}: \`${program} machinefile apply --on ${pasted(machine.name())} --remove\` shows what taking ${them} back does`,
    ];
}

function saying(plan: Prepared, says: readonly string[]): Prepared {
    return says.length === 0 ? plan : { ...plan, notices: [...(plan.notices ?? []), ...says] };
}

// invariant: the key `plugins` plans the plugins it lists, and, asked to take back, keeps every plugin the packs of
// the file still name; the packs are read only then, or when a plugin's manager is one the plan would bring, to learn
// whether a plugin the file names brings it. Its record keeps the entries of the file, and every plugin it kept before
// that no apply took back: one whose line left the file, and one whose manager cannot say what it holds, so the next
// apply asked to take back finds it.
export async function preparePlugins(
    context: Context,
    handed: Handed,
    machine: Machine,
    told: Asked,
): Promise<Prepared> {
    const inPacks = async () => await packed(context, handed, namesUnder(context, packsKey));
    const policies = { ...policiesOf(context), files: inPacks };
    const { dropped, plan } = await prepare(context, handed, machine, {
        after: told.gone.length > 0 ? await inPacks() : [],
        beside: async () => ({
            after: await inPacks().catch((): readonly string[] => []),
            before: [],
        }),
        gone: told.gone,
        policies,
        wanted: told.wanted,
    });
    const now = told.wanted ?? [];
    const before = listed(recordOf(context).get(pluginsKey)).filter(
        ([name]) => !dropped.includes(name) && !now.includes(name),
    );
    const said = await staying(context, handed, machine, {
        named: async () => [...now, ...(await inPacks())],
        policies,
        stays: told.gone.length > 0 ? [] : before.map(([name]) => name),
    });
    const filed = documentsOf(context).get(pluginsKey) ?? JSON.stringify(now);
    const kept = [...listed(filed), ...before];
    return recording(
        saying(plan, said),
        told.wanted === undefined && kept.length === 0
            ? ''
            : JSON.stringify(kept.map(([, entry]) => entry)),
    );
}

// invariant: the key `packs` plans the plugins of its packs after the plugins the key `plugins` lists, and leaves
// those to it. Its record keeps every plugin of its packs, and every plugin its record kept before that it did not
// drop now: a plugin a pack no longer names stays in it, whether the apply that left it took nothing back or installed
// nothing, until an apply asked to take back takes it, leaves it to the record of `plugins`, or finds no record of
// the machine holding it. It is never taken back while the file still names it under either key. A record that keeps
// nothing, of a file that no longer holds the key, is dropped.
export async function preparePacks(
    context: Context,
    handed: Handed,
    machine: Machine,
    told: Asked,
): Promise<Prepared> {
    const wanted =
        told.wanted === undefined ? undefined : await packed(context, handed, told.wanted);
    const record = recordOf(context);
    const listing = namesUnder(context, pluginsKey);
    const theirs = recordedPlugins(record.get(pluginsKey));
    const policies = {
        ...policiesOf(context),
        files: async () => await Promise.resolve(listing),
    };
    const { dropped, plan } = await prepare(context, handed, machine, {
        before: listing,
        beside: async () => await Promise.resolve({ after: [], before: listing }),
        gone: told.gone,
        policies,
        theirs,
        wanted,
    });
    const now = wanted ?? [];
    const before = recordedPlugins(record.get(packsKey)).filter(
        (name) => !dropped.includes(name) && !now.includes(name),
    );
    const kept = [...now, ...before];
    const said = await staying(context, handed, machine, {
        named: async () => await Promise.resolve([...listing, ...now]),
        policies,
        stays: told.gone.length > 0 ? [] : before,
        theirs,
    });
    return recording(
        saying(plan, said),
        wanted === undefined && kept.length === 0 ? '' : JSON.stringify(kept),
    );
}
