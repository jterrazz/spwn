import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { MoveInput, UpdateInput } from '../../contract/inputs.ts';
import { notInstalled, noWay } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import { followedPolicies } from './followed.ts';
import { keysOf, methodTo, movable, updatable } from './managed.ts';
import { missingPlugin, recordNamed } from './naming.ts';
import { recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { saidLeft } from './saying.ts';
import { rightful } from './sharing.ts';
import type { Moving } from './switching.ts';
import { systemOf } from './system.ts';
import { sightedHere, typedOf } from './typed.ts';
import { unlessGone, updatedAll } from './updating.ts';

type At = { readonly handed: Handed; readonly machine: Machine };

export function words(given: string): readonly string[] {
    return given.split(/\s+/u).filter((one) => one !== '');
}

// value: what an update of the names typed, or of every record, would run, what it leaves, and what it says beside: the
// tools no record names are read when it is asked, as they then stand.
export async function updatingOf(context: Context, at: At, input: UpdateInput) {
    const { handed, machine } = at;
    const records = await recordsOf(context, handed, machine);
    const typed = words(input.plugin ?? '');
    const {
        named: only,
        seen,
        unread,
    } = typed.length === 0
        ? { named: [], ...(await sightedHere(context, at, records)) }
        : await typedOf(context, at, records, typed);
    const keys = await keysOf(context, handed.library, input.manager);
    const chosen = records.filter(
        (record) =>
            (typed.length === 0 || only.includes(record.plugin)) &&
            (keys.length === 0 || keys.includes(record.way)),
    );
    updatable(await followedPolicies(context, handed, machine), chosen);
    const { here, left: gone } = await unlessGone(context, handed, machine, chosen);
    const { acts, besides, left } = await updatedAll(
        context,
        at,
        here,
        async (all) => await rightful(context, at, here, all),
    );
    const there = seen.filter((one) => keys.length === 0 || keys.includes(one.way));
    const told = async () => [
        ...[...gone, ...besides].map((one) => one.says),
        ...(await saidLeft(context, machine, there)),
        ...(keys.length === 0 ? unread : []),
    ];
    return { acts, here, left, told };
}

// value: the plugin a move names, its record, and the way it would go to.
export async function movingOf(
    context: Context,
    { handed, machine }: At,
    typed: MoveInput,
): Promise<Moving> {
    const records = await recordsOf(context, handed, machine);
    const plugin = recordNamed(records, [typed.plugin])[0] ?? typed.plugin;
    const old = records.find((record) => record.plugin === plugin);
    if (old === undefined) {
        throw notInstalled.of(plugin);
    }
    const [manifest, found, source] = await handed.library.plugin(context, plugin);
    if (!found || manifest === undefined) {
        throw await missingPlugin(context, handed.library, plugin);
    }
    const { app } = manifest;
    if (app === undefined) {
        throw noWay.of(`${plugin} by ${typed.to}`);
    }
    const keys = await keysOf(context, handed.library, typed.to);
    const to = methodTo(
        app,
        { ...typed, from: old.way, keys, plugin },
        await systemOf(context, machine, handed.wait),
    );
    movable(await followedPolicies(context, handed, machine), plugin, way(to));
    return { app, old, records, source, to };
}
