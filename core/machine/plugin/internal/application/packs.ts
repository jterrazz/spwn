import { documentsOf, recording, recordOf } from '../../../../extension/filed.ts';
import type { Prepared } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { noPack } from '../../contract/modes.ts';
import { prepare } from './key.ts';
import type { Asked } from './key.ts';
import { entriesIn, policiesOf } from './pins.ts';
import type { Handed } from './reading.ts';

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
    handed: Handed,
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

// value: the entries of a document of `plugins`, as the file writes them; none for none.
function listed(raw: string | undefined): readonly unknown[] {
    const read: unknown = raw === undefined || raw === '' ? [] : JSON.parse(raw);
    return Array.isArray(read) ? read : [];
}

// invariant: the key `plugins` plans the plugins it lists, and, asked to take back, keeps every plugin the packs of
// the file still name; the packs are read only then, or when a plugin's manager is one the plan would bring, to learn
// whether a plugin the file names brings it. A plugin whose manager cannot say what it holds stays in the record of the
// file, so the next apply asked to take back tries it again.
export async function preparePlugins(
    context: Context,
    handed: Handed,
    machine: Machine,
    told: Asked,
): Promise<Prepared> {
    const after =
        told.gone.length > 0 ? await packed(context, handed, namesUnder(context, packsKey)) : [];
    const { mute, plan } = await prepare(context, handed, machine, {
        after,
        beside: async () => ({
            after: await packed(context, handed, namesUnder(context, packsKey)).catch(
                (): readonly string[] => [],
            ),
            before: [],
        }),
        gone: told.gone,
        policies: {
            ...policiesOf(context),
            files: async () => await packed(context, handed, namesUnder(context, packsKey)),
        },
        wanted: told.wanted,
    });
    const filed = listed(documentsOf(context).get(pluginsKey));
    return mute.length === 0 ? plan : recording(plan, JSON.stringify([...filed, ...mute]));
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
    const { dropped, plan } = await prepare(context, handed, machine, {
        before: namesUnder(context, pluginsKey),
        beside: async () =>
            await Promise.resolve({ after: [], before: namesUnder(context, pluginsKey) }),
        gone: told.gone,
        policies: {
            ...policiesOf(context),
            files: async () => await Promise.resolve(namesUnder(context, pluginsKey)),
        },
        theirs: recordedPlugins(record.get(pluginsKey)),
        wanted,
    });
    const now = wanted ?? [];
    const before = recordedPlugins(record.get(packsKey)).filter(
        (name) => !dropped.includes(name) && !now.includes(name),
    );
    const kept = [...now, ...before];
    return recording(plan, wanted === undefined && kept.length === 0 ? '' : JSON.stringify(kept));
}
