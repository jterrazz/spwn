import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import type { Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import type { MoveInput, UpdateInput } from '../../contract/inputs.ts';
import { notInstalled, noWay } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import { followedPolicies } from './followed.ts';
import { keysOf, methodTo, movable, saidUnread, updatable } from './managed.ts';
import { missingPlugin, recordNamed } from './naming.ts';
import { needingNode, oldEnough, saidOld } from './oldest.ts';
import { tellChosen } from './parting.ts';
import type { Act } from './planning.ts';
import { read, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import type { Policies } from './resolving.ts';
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

// value: whether a step asks for the very version its record holds: the copy is still Spwn's, so it would change nothing.
function current(records: readonly Install[], { exact, plugin }: Act): boolean {
    const record = records.find((one) => one.plugin === plugin);
    const held = record?.versions?.find((one) => one.name === exact?.name);
    return held !== undefined && held.version === exact?.version;
}

// invariant: what an update says of a Node older than one of the plugins it moves needs never stops it. Only those that
// say one are read with what they require, which names who gives it, and alone when an install of all that is refused.
export async function onOldNode(
    context: Context,
    { handed, machine }: At,
    given: {
        readonly acts: readonly Act[];
        readonly policies: Policies | undefined;
        readonly records: readonly Install[];
    },
): Promise<readonly string[]> {
    const { acts, policies, records } = given;
    const moved = [...new Set(acts.map((act) => act.plugin))];
    const asked = { policies, requiring: false, wanted: moved };
    const mine = moved.length === 0 ? [] : await read(context, handed, machine, asked);
    const wanted = mine.filter((one) => one.manifest.needs !== undefined).map((one) => one.name);
    if (wanted.length === 0) {
        return [];
    }
    const whole = read(context, handed, machine, { policies, requiring: true, wanted });
    const chosen = await whole.catch((error: unknown) => {
        if (failure(error) === undefined) {
            throw error;
        }
        return mine;
    });
    const { wait } = handed;
    return await saidOld(context, machine, { acts, chosen, policies, records, wait });
}

// value: what an update says of a plugin that is there by what it placed alone.
function saidPlaced(plugin: string): string {
    return `${plugin}: no app of it is recorded here, so an update moves nothing. Installing it again places what its file gives now`;
}

// value: what an update of the names typed, or of every record, would run, what it leaves, and what it says beside: the
// tools no record names are read when it is asked, as they then stand.
export async function updatingOf(context: Context, at: At, input: UpdateInput) {
    const { handed, machine } = at;
    const records = await recordsOf(context, handed, machine);
    const typed = words(input.plugin ?? '');
    const {
        marked,
        named: only,
        seen,
        unread,
    } = typed.length === 0
        ? { marked: [], named: [], ...(await sightedHere(context, at, records)) }
        : await typedOf(context, at, records, { names: typed });
    const covered = await keysOf(context, handed.library, input.manager);
    const { keys } = covered;
    const chosen = records.filter(
        (record) =>
            (typed.length === 0 || only.includes(record.plugin)) &&
            (keys.length === 0 || keys.includes(record.way)),
    );
    const policies = await followedPolicies(context, handed, machine);
    updatable(policies, chosen);
    if (typed.length > 0) {
        tellChosen(
            context,
            chosen.map((record) => record.plugin),
        );
    }
    const { here, left: gone } = await unlessGone(context, handed, machine, chosen);
    const { acts, besides, left } = await updatedAll(
        context,
        { ...at, asker: typed.length === 0 ? 'all' : 'named' },
        here,
        async (all) => {
            const mine = await rightful(context, at, here, all);
            return { ...mine, acts: mine.acts.filter((act) => !current(here, act)) };
        },
    );
    const there = seen.filter((one) => keys.length === 0 || keys.includes(one.way));
    const older = await onOldNode(context, at, { acts, policies, records });
    const told = async () => [
        ...[...gone, ...besides].map((one) => one.says),
        ...marked.map(saidPlaced),
        ...older,
        ...(await saidLeft(context, machine, there)),
        ...(keys.length === 0 ? unread : saidUnread(input.manager, covered)),
    ];
    return { acts, here, left, told };
}

// invariant: a move starts the tool on the Node an install of it would, so it is refused beside one too old for it.
async function newEnough(
    context: Context,
    { handed, machine }: At,
    given: {
        readonly manifest: Manifest;
        readonly plugin: string;
        readonly policies: Policies | undefined;
        readonly records: readonly Install[];
    },
): Promise<readonly string[]> {
    const { manifest, plugin, policies, records } = given;
    if (manifest.needs === undefined) {
        return [];
    }
    const chosen = await read(context, handed, machine, {
        policies,
        requiring: true,
        wanted: [plugin],
    });
    const acts = [{ plugin }];
    return await oldEnough(context, machine, {
        acts,
        chosen,
        policies,
        records,
        wait: handed.wait,
    });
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
    const [manifest, found, source, runs] = await handed.library.plugin(context, plugin);
    if (!found || manifest === undefined) {
        throw await missingPlugin(context, handed.library, plugin);
    }
    const { app } = manifest;
    if (app === undefined) {
        throw noWay.of(`${plugin} by ${typed.to}`);
    }
    const covered = await keysOf(context, handed.library, typed.to);
    const to = methodTo(
        app,
        { ...typed, ...covered, from: old.way, plugin },
        await systemOf(context, machine, handed.wait),
    );
    const policies = await followedPolicies(context, handed, machine);
    movable(policies, plugin, way(to));
    const says = await newEnough(
        context,
        { handed, machine },
        {
            manifest,
            plugin,
            policies,
            records,
        },
    );
    const others = records.filter((one) => one.plugin !== plugin);
    const gives = manifest.provides?.includes('node') === true;
    const needs = gives ? await needingNode(context, handed, others) : [];
    const told = [...saidUnread(typed.to, covered), ...says];
    return { app, needs, old, records, runs, says: told, source, to };
}
