import type { AsRoot, Carried as Done, Prepared } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { recordUnwritten } from '../../contract/modes.ts';
import { still } from './exact.ts';
import { installs, removals } from './planning.ts';
import type { Act } from './planning.ts';
import { errorOf, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { lists, refreshed } from './refreshed.ts';
import { asked, asUser, carry, finished, onMac } from './running.ts';
import type { Carried } from './running.ts';
import { cut, settle } from './settling.ts';

// value: the plugins a document of the key lists, by their Library names.
export function listed(wanted: readonly string[]): readonly string[] {
    return wanted;
}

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

// invariant: the plan carried as an install and a removal carry theirs: the guards first, then the refresh of apt's
// lists that a plan asking apt shows first, then each manager asked again for every package the plan named, at the
// version it named, before any other step; a refresh or a re-ask refused ends the carry there; every record begun written
// before a manager runs, each read again after, then the removals, which a failure of the installs never reaches; a
// guard of an admin step killed stops it whole, leaves every record it began begun, and every removal's as it was.
async function carriedOut(
    context: Context,
    handed: Handed,
    machine: Machine,
    plan: Plan & { readonly root: AsRoot },
): Promise<readonly [readonly Done[], Error | undefined]> {
    const { root } = plan;
    const [first, installs] = lists(plan.installs);
    asked(context, installs);
    const acts = [...plan.installs, ...plan.removes];
    asUser(handed, acts);
    const mac = await onMac(context, handed, machine, acts);
    const given = { handed, mac, machine, root };
    const listed = await carry(context, given, first);
    if (listed.failed !== undefined) {
        return [done(listed), listed.failed];
    }
    try {
        await still(context, machine, installs);
        for (const record of plan.begun) {
            try {
                await handed.records.put(context, record);
            } catch (error) {
                throw recordUnwritten.because(record.plugin, error);
            }
        }
    } catch (error) {
        return [done(listed), errorOf(error)];
    }
    const installed = await carry(context, given, installs);
    if (installed.unsupervised) {
        await cut(context, handed, {
            acts: installs,
            ran: installed.changed.steps.length,
            records: plan.begun,
        });
        return [[...done(listed), ...done(installed)], installed.failed];
    }
    let { failed } = installed;
    await settle(context, handed, machine, {
        finished: finished(installs, installed.changed),
        records: plan.begun,
        removal: false,
    }).catch((error: unknown) => {
        failed ??= errorOf(error);
    });
    if (failed !== undefined) {
        return [[...done(listed), ...done(installed)], failed];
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
    return [[...done(listed), ...done(installed), ...done(took)], took.failed ?? failed];
}

// invariant: the key `plugins` of a Machinefile installs through the path of `plugins install` alone, and names no
// plugin again: a recorded plugin whose source or fetched body changed since its install refuses the whole plan, and is
// confirmed again by name with `plugins install --confirm`, never by the file. Each record is written before its
// manager runs and read again after; a step whose writes cannot be said runs only on the owner's word, and on a Mac a
// script runs confined. Its admin steps run through the one authorization the Machinefile holds for the whole plan,
// and one whose guard was killed answers `plugins.root-unsupervised`, which the Machinefile reads along its chain.
// Asked to take back, it takes back only a plugin a record of the machine holds, only what that record says its
// install added, and never one a plugin the file still wants requires.
export async function prepare(
    context: Context,
    handed: Handed,
    machine: Machine,
    keyed: { readonly wanted: readonly string[] | undefined; readonly gone: readonly string[] },
): Promise<Prepared> {
    const { gone, wanted } = keyed;
    const records = await recordsOf(context, handed, machine);
    const planned =
        wanted !== undefined && wanted.length > 0
            ? await installs(context, handed, machine, { named: [], records, wanted })
            : { acts: [], needed: [], records: [] };
    const left = gone.filter((name) => !planned.needed.includes(name));
    const taking = await removals(context, handed, machine, { names: left, records });
    const plan: Plan = {
        begun: planned.records,
        installs: refreshed(planned.acts),
        removes: taking.acts,
        removing: taking.records,
    };
    return {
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
}
