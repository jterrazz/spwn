import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { planChanged, recordUnwritten } from '../../contract/modes.ts';
import { begin } from '../domain/record.ts';
import { inventories, inventoryOf } from './held.ts';
import type { Act, Progress } from './planning.ts';
import type { Handed } from './reading.ts';

// value: the record a move begins for the new copy, from what the machine holds of its names now.
export async function movedTo(
    context: Context,
    machine: Machine,
    to: {
        readonly names: readonly string[];
        readonly plugin: string;
        readonly source: string;
        readonly way: string;
    },
): Promise<Install> {
    const { known } = await inventoryOf(context, machine, to.way);
    const begun = begin(to.plugin, to.names, known);
    return {
        added: begun.added,
        begun: true,
        machine: machine.name(),
        names: begun.names,
        plugin: to.plugin,
        source: to.source,
        way: to.way,
    };
}

export async function written(context: Context, handed: Handed, record: Install): Promise<void> {
    try {
        await handed.records.put(context, record);
    } catch (error) {
        throw recordUnwritten.because(record.plugin, error);
    }
}

export type Plan = {
    readonly progress?: ReadonlyMap<string, Progress> | undefined;
    readonly records: readonly Install[];
    readonly acts: readonly Act[];
};

// invariant: an earlier step may take long enough for another installer to supply
// a later package. A tentative addition needs a fresh absence before its own step.
export function rechecking(
    context: Context,
    machine: Machine,
    records: readonly Install[],
    progress?: Plan['progress'],
): (act: Act) => Promise<void> {
    let first = true;
    return async (act) => {
        if (first) {
            first = false;
            return;
        }
        const name = act.exact?.name;
        const record = records.find((one) => one.plugin === act.plugin);
        if (name === undefined || record?.added.includes(name) !== true) {
            return;
        }
        if (progress?.get(act.plugin)?.prior?.added.includes(name) === true) {
            return;
        }
        const { known } = await inventoryOf(context, machine, record.way);
        if (known(name)) {
            throw planChanged.of(act.plugin);
        }
    };
}

// invariant: no new claim survives a stale or unreadable inventory. A manager supplied by
// this plan is first readable after bootstrap, just before its own first package step.
export function starting(context: Context, handed: Handed, machine: Machine, plan: Plan) {
    const records: Install[] = [];
    const deferred = new Set(
        plan.acts.filter((act) => act.later !== undefined).map((act) => act.plugin),
    );
    const begun = async (): Promise<void> => {
        const snapshot = inventories(context, machine);
        const ready = plan.records.filter((record) => !deferred.has(record.plugin));
        for (const record of ready) {
            if (record.way !== 'script') {
                const { known } = await snapshot(record.way);
                const prior = plan.progress?.get(record.plugin)?.prior?.added ?? [];
                if (record.added.some((name) => !prior.includes(name) && known(name))) {
                    throw planChanged.of(record.plugin);
                }
            }
        }
        for (const record of ready) {
            await written(context, handed, record);
            records.push(record);
        }
    };
    const check = rechecking(context, machine, records, plan.progress);
    const before = async (act: Act): Promise<void> => {
        await check(act);
        if (!deferred.delete(act.plugin)) {
            return;
        }
        const record = plan.records.find((one) => one.plugin === act.plugin);
        if (record !== undefined) {
            const { known } = await inventoryOf(context, machine, record.way);
            const progress = plan.progress?.get(record.plugin);
            const additions =
                progress?.required.filter(
                    (name) => !known(name) && progress.prior?.names.includes(name) !== true,
                ) ?? [];
            const next = { ...record, added: [...new Set([...record.added, ...additions])] };
            await written(context, handed, next);
            records.push(next);
        }
    };
    return { before, begun, records };
}
