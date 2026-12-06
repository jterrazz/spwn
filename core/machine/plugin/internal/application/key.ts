import { documentsOf, recordOf, recording } from '../../../../extension/filed.ts';
import type { AsRoot, Carried as Done, Prepared } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { strict } from '../../../../extension/strict.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { listed as names } from '../../contract/documents.ts';
import type { Install } from '../../contract/documents.ts';
import { noPack, recordUnwritten } from '../../contract/modes.ts';
import { still } from './exact.ts';
import { installs, removals } from './planning.ts';
import type { Act } from './planning.ts';
import { errorOf, read, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { lists, refreshed } from './refreshed.ts';
import { asked, asUser, carry, finished, onMac } from './running.ts';
import type { Carried } from './running.ts';
import { cut, settle } from './settling.ts';

// value: the two keys of a Machinefile this brick gives, by their names.
export const pluginsKey = 'plugins';
export const packsKey = 'packs';

// value: the plugins a document of the key lists, by their Library names.
export function listed(wanted: readonly string[]): readonly string[] {
    return wanted;
}

// value: a document of `packs` names no item: its record keeps the plugins its packs held.
export function none(): readonly string[] {
    return [];
}

// value: the plugins a document of either key of this brick names, or the record of `packs` keeps; none for none.
export function recordedPlugins(raw: string | undefined): readonly string[] {
    return raw === undefined || raw === '' || raw === 'null' ? [] : strict(raw, names);
}

// value: the names the file a plan is read in gives under one key of this brick, read as that key reads them; none
// when it gives none, or when the key is planned alone.
function namesUnder(context: Context, key: string): readonly string[] {
    return recordedPlugins(documentsOf(context).get(key));
}

// value: what the Machinefile asks of a key of this brick: the document it wants, none when the file no longer holds
// the key, and the items to take back.
type Asked = {
    readonly wanted: readonly string[] | undefined;
    readonly gone: readonly string[];
};

function done(carried: Carried): readonly Done[] {
    return carried.changed.steps.map((step, at) => ({
        does: step.does,
        output: carried.outputs[at] ?? '',
    }));
}

type Plan = {
    readonly installs: readonly Act[];
    readonly begun: readonly Install[];
    readonly removes: readonly Act[];
    readonly removing: readonly Install[];
};

// value: each manager asked again for every package the plan named, at the version it named, then every record the
// plan begins written: the failure that refuses the carry before any other step, or none.
async function begin(
    context: Context,
    handed: Handed,
    machine: Machine,
    plan: { readonly acts: readonly Act[]; readonly begun: readonly Install[] },
): Promise<Error | undefined> {
    try {
        await still(context, machine, plan.acts);
        for (const record of plan.begun) {
            try {
                await handed.records.put(context, record);
            } catch (error) {
                throw recordUnwritten.because(record.plugin, error);
            }
        }
        return undefined;
    } catch (error) {
        return errorOf(error);
    }
}

// invariant: the plan carried as an install and a removal carry theirs: the guards first, then the refresh of apt's
// lists that a plan asking apt shows first, then each manager asked again for every package the plan named, at the
// version it named, before any other step; a refresh or a re-ask refused ends the carry there; every record begun
// written before a manager runs, each read again after, then the removals, which a failure of the installs never
// reaches; a guard of an admin step killed stops it whole, leaves every record it began begun, and every removal's as
// it was.
async function carriedOut(
    context: Context,
    handed: Handed,
    machine: Machine,
    plan: Plan & { readonly root: AsRoot },
): Promise<readonly [readonly Done[], Error | undefined]> {
    const [refresh, rest] = lists(plan.installs);
    asked(context, rest);
    const acts = [...plan.installs, ...plan.removes];
    asUser(handed, acts);
    const mac = await onMac(context, handed, machine, acts);
    const given = { handed, mac, machine, root: plan.root };
    const refreshing = await carry(context, given, refresh);
    const refused =
        refreshing.failed ??
        (await begin(context, handed, machine, { acts: rest, begun: plan.begun }));
    if (refused !== undefined) {
        return [done(refreshing), refused];
    }
    const installed = await carry(context, given, rest);
    const ran = [...done(refreshing), ...done(installed)];
    if (installed.unsupervised) {
        await cut(context, handed, {
            acts: rest,
            ran: installed.changed.steps.length,
            records: plan.begun,
        });
        return [ran, installed.failed];
    }
    let { failed } = installed;
    await settle(context, handed, machine, {
        finished: finished(rest, installed.changed),
        records: plan.begun,
        removal: false,
    }).catch((error: unknown) => {
        failed ??= errorOf(error);
    });
    if (failed !== undefined) {
        return [ran, failed];
    }
    const took = await carry(context, given, plan.removes);
    if (!took.unsupervised) {
        await settle(context, handed, machine, {
            finished: finished(plan.removes, took.changed),
            records: plan.removing,
            removal: true,
        }).catch((error: unknown) => {
            failed ??= errorOf(error);
        });
    }
    return [[...ran, ...done(took)], took.failed ?? failed];
}

// value: the plugins of the packs named, each pack read from the Library in the order named, each plugin once, in the
// order its first pack names it.
async function packed(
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

// value: every plugin the order of the plugins given reads, the ones they require included; none for none.
async function neededOf(
    context: Context,
    handed: Handed,
    machine: Machine,
    wanted: readonly string[],
): Promise<readonly string[]> {
    if (wanted.length === 0) {
        return [];
    }
    const chosen = await read(context, handed, machine, { requiring: true, wanted });
    return chosen.map((one) => one.name);
}

// value: what one key of the plugins asks of a plan: the plugins it wants, none when the file no longer holds it, the
// ones to take back, the plugins another key of the file installs before it, which it plans after and leaves to that
// key, the plugins another key of the file wants after it, which it never takes back, and the plugins the record of
// another key of the file lists, which that key takes back.
type Keyed = {
    readonly wanted: readonly string[] | undefined;
    readonly gone: readonly string[];
    readonly before?: readonly string[];
    readonly after?: readonly string[];
    readonly theirs?: readonly string[];
};

// value: a key's plan, and the plugins handed to take back that it no longer keeps: the ones it takes back, the ones
// the other key's record takes back, and the ones no record of the machine holds anymore.
type Answered = { readonly plan: Prepared; readonly dropped: readonly string[] };

// invariant: the keys `plugins` and `packs` of a Machinefile install through the path of `plugins install` alone,
// and name no plugin again: a recorded plugin whose source or fetched body changed since its install refuses the
// whole plan, and is confirmed again by name with `plugins install --confirm`, never by the file. The two are one
// union in order: `plugins` first, then the plugins of the packs it does not install; neither plans a plugin the
// other's order holds twice. Each record is written before its manager runs and read again after; a step whose writes
// cannot be said runs only on the owner's word, and on a Mac a script runs confined. Its admin steps run through the
// one authorization the Machinefile holds for the whole plan, and one whose guard was killed answers
// `plugins.root-unsupervised`, which the Machinefile reads along its chain. Asked to take back, a key takes back only
// a plugin a record of the machine holds, only what that record says its install added, and never one the file still
// wants, by either key, or one a plugin it still wants requires; a plugin both records list, the file names under
// neither, is taken back once, by the key `plugins`.
async function prepare(
    context: Context,
    handed: Handed,
    machine: Machine,
    keyed: Keyed,
): Promise<Answered> {
    const { gone, wanted } = keyed;
    const before = keyed.before ?? [];
    const records = await recordsOf(context, handed, machine);
    const planned =
        wanted !== undefined && wanted.length > 0
            ? await installs(context, handed, machine, {
                  fetches: true,
                  named: [],
                  records,
                  wanted,
              })
            : { acts: [], needed: [], records: [] };
    const theirs = planned.acts.length > 0 ? await neededOf(context, handed, machine, before) : [];
    const wantedStill =
        gone.length > 0
            ? [
                  ...planned.needed,
                  ...(await neededOf(context, handed, machine, [
                      ...before,
                      ...(keyed.after ?? []),
                  ])),
              ]
            : [];
    const dropped = gone.filter((name) => !wantedStill.includes(name));
    const left = dropped.filter((name) => !(keyed.theirs ?? []).includes(name));
    const taking = await removals(context, handed, machine, { names: left, records });
    const plan: Plan = {
        begun: planned.records.filter((record) => !theirs.includes(record.plugin)),
        installs: refreshed(planned.acts.filter((act) => !theirs.includes(act.plugin))),
        removes: taking.acts,
        removing: taking.records,
    };
    const prepared: Prepared = {
        carry: async (carrying, root) => {
            try {
                return await carriedOut(carrying, handed, machine, { ...plan, root });
            } catch (error) {
                return [[], errorOf(error)];
            }
        },
        removes: left
            .map((item) => ({
                item,
                steps: taking.acts.filter((act) => act.plugin === item).map((act) => act.step),
            }))
            .filter((removal) => removal.steps.length > 0),
        steps: plan.installs.map((act) => act.step),
    };
    return { dropped, plan: prepared };
}

// invariant: the key `plugins` plans the plugins it lists, and, asked to take back, keeps every plugin the packs of
// the file still name; the packs are read only then.
export async function preparePlugins(
    context: Context,
    handed: Handed,
    machine: Machine,
    told: Asked,
): Promise<Prepared> {
    const after =
        told.gone.length > 0 ? await packed(context, handed, namesUnder(context, packsKey)) : [];
    const { plan } = await prepare(context, handed, machine, {
        after,
        gone: told.gone,
        wanted: told.wanted,
    });
    return plan;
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
        gone: told.gone,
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
