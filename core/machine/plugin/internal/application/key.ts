import type { AsRoot, Carried as Done, Prepared } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { recordUnwritten } from '../../contract/modes.ts';
import { still } from './exact.ts';
import { asUser } from './guarding.ts';
import { consented } from './judged.ts';
import { installs, removals } from './planning.ts';
import type { Act, Progress } from './planning.ts';
import { errorOf, read, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { lists, refreshed } from './refreshed.ts';
import type { Policies } from './resolving.ts';
import { asked, carry, finished, onMac } from './running.ts';
import type { Carried } from './running.ts';
import { cut, settle } from './settling.ts';
import type { Beside } from './whole.ts';

// value: what the Machinefile asks of a key of this brick: the document it wants, none when the file no longer holds
// the key, and the items to take back.
export type Asked = {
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
    readonly progress: ReadonlyMap<string, Progress> | undefined;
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

// invariant: the plan carried as an install and a removal carry theirs: the guards first, a plugin changed since its
// install refused with no word given (`consented`) among them, then the refresh of apt's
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
    consented(context, rest);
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
            progress: plan.progress,
        });
        return [ran, installed.failed];
    }
    let { failed } = installed;
    await settle(context, handed, machine, {
        finished: finished(rest, installed.changed),
        ran: installed.ran,
        progress: plan.progress,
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
            ran: took.ran,
            records: plan.removing,
            removal: true,
        }).catch((error: unknown) => {
            failed ??= errorOf(error);
        });
    }
    return [[...ran, ...done(took)], took.failed ?? failed];
}

// value: every plugin the order of the plugins given reads, the ones they require included; none for none.
async function neededOf(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: { readonly wanted: readonly string[]; readonly policies?: Policies | undefined },
): Promise<readonly string[]> {
    if (given.wanted.length === 0) {
        return [];
    }
    const chosen = await read(context, handed, machine, { ...given, requiring: true });
    return chosen.map((one) => one.name);
}

// value: every plugin the other key of the file installs before this one or wants after it, the ones they require
// included, which this key never takes back.
async function afterAll(
    context: Context,
    handed: Handed,
    machine: Machine,
    keyed: Keyed,
): Promise<readonly string[]> {
    const wanted = [...(keyed.before ?? []), ...(keyed.after ?? [])];
    return await neededOf(context, handed, machine, { policies: keyed.policies, wanted });
}

// value: what one key of the plugins asks of a plan: the plugins it wants, none when the file no longer holds it, the
// ones to take back, the plugins another key of the file installs before it, which it plans after and leaves to that
// key, the plugins another key of the file wants after it, which it never takes back, and the plugins the record of
// another key of the file lists, which that key takes back, and what the other key plans beside this one, over which
// a skill or an MCP server is held.
type Keyed = {
    readonly wanted: readonly string[] | undefined;
    readonly gone: readonly string[];
    readonly before?: readonly string[];
    readonly after?: readonly string[];
    readonly theirs?: readonly string[];
    readonly policies?: Policies;
    readonly beside?: Beside;
};

// value: a key's plan, and the plugins handed to take back that it no longer keeps: the ones it takes back, the ones
// the other key's record takes back, and the ones no record of the machine holds anymore.
type Answered = { readonly plan: Prepared; readonly dropped: readonly string[] };

// value: the removals of a plan, each plugin taken back with its steps, none for a plugin with no step.
function removesOf(left: readonly string[], acts: readonly Act[]): Prepared['removes'] {
    return left
        .map((item) => ({
            item,
            steps: acts.filter((act) => act.plugin === item).map((act) => act.step),
        }))
        .filter((removal) => removal.steps.length > 0);
}

// invariant: the keys `plugins` and `packs` of a Machinefile install through the path of `plugins install` alone,
// and name no plugin again. A recorded plugin whose file, or a file it takes from the store, changed since its install
// is planned again, each step saying "changed since its install" and its sum now, so the plan's digest names those
// bytes; its carry runs only on the word given to the day's apply of that plan, never at night, where it is
// `plugins.source-changed` and nothing of the key runs (DECISIONS of 2026-12-10, FLEET-CONSENT). A changed way
// refuses the whole plan, which names the command that confirms the plugin again by name, `plugins install
// --confirm`. The two are one
// union in order: `plugins` first, then the plugins of the packs it does not install; neither plans a plugin the
// other's order holds twice. Each record is written before its manager runs and read again after; a step whose writes
// cannot be said runs only on the owner's word, and on a Mac a script runs confined. Its admin steps run through the
// one authorization the Machinefile holds for the whole plan, and one whose guard was killed answers
// `plugins.root-unsupervised`, which the Machinefile reads along its chain. Asked to take back, a key takes back only
// a plugin a record of the machine holds, only what that record says its install added, and never one the file still
// wants, by either key, or one a plugin it still wants requires; a plugin both records list, the file names under
// neither, is taken back once, by the key `plugins`. What the plan only says, a skill or an MCP server left and why, is
// one of its notices, never a step, so a machine where nothing else differs plans nothing.
export async function prepare(
    context: Context,
    handed: Handed,
    machine: Machine,
    keyed: Keyed,
): Promise<Answered> {
    const { gone, policies, wanted } = keyed;
    const before = keyed.before ?? [];
    const records = await recordsOf(context, handed, machine);
    const planned =
        wanted !== undefined && wanted.length > 0
            ? await installs(context, handed, machine, {
                  fetches: true,
                  marks: true,
                  named: [],
                  policies,
                  beside: keyed.beside,
                  records,
                  wanted,
              })
            : { acts: [], needed: [], notices: [], progress: undefined, records: [] };
    const theirs =
        planned.acts.length + planned.notices.length > 0
            ? await neededOf(context, handed, machine, { policies, wanted: before })
            : [];
    const wantedStill =
        gone.length > 0
            ? [...planned.needed, ...(await afterAll(context, handed, machine, keyed))]
            : [];
    const dropped = gone.filter((name) => !wantedStill.includes(name));
    const left = dropped.filter((name) => !(keyed.theirs ?? []).includes(name));
    const taking = await removals(context, handed, machine, { names: left, records });
    const plan: Plan = {
        progress: planned.progress,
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
        removes: removesOf(left, taking.acts),
        steps: plan.installs.map((act) => act.step),
        notices: [
            ...planned.notices.filter((notice) => !theirs.includes(notice.plugin)),
            ...taking.notices,
        ].map((notice) => notice.says),
    };
    return { dropped, plan: prepared };
}
