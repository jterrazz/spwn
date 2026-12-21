import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { recordUnwritten } from '../../contract/modes.ts';
import { transition } from '../domain/record.ts';
import { stage } from './beginning.ts';
import type { Attempt } from './beginning.ts';
import { inventories, inventoryOf } from './held.ts';
import type { Act, Planned } from './planning.ts';
import type { Handed } from './reading.ts';

export async function publish(
    context: Context,
    handed: Handed,
    record: Install,
    next: Install | undefined,
): Promise<void> {
    try {
        await (next === undefined
            ? handed.records.forget(context, record.machine, record.plugin)
            : handed.records.put(context, next));
    } catch (error) {
        throw recordUnwritten.because(record.plugin, error);
    }
}

function staged({ deferred, checking, taking }: Attempt): boolean {
    return deferred !== true && checking !== true && taking?.length !== 0;
}

// invariant: the shelf holds no new removal rights until the command starts.
// A failed batch can leave only reservations if even the rollback fails.
export function starting(
    context: Context,
    handed: Handed,
    machine: Machine,
    plan: Pick<Planned, 'records'>,
) {
    const records: Attempt[] = [];
    const write = async (attempt: Attempt) => {
        const { record, taking } = attempt;
        const next = taking === undefined ? record : { ...record, begun: true, pending: taking };
        await publish(context, handed, record, next);
        records.push(attempt);
    };
    const begun = async (): Promise<void> => {
        const snapshot = inventories(context, machine);
        const ready = plan.records.filter(staged);
        for (const { record, required, taking } of ready) {
            if (taking === undefined && record.way !== 'script') {
                transition(record, await snapshot(record.way), { kind: 'check', names: required });
            }
        }
        try {
            for (const attempt of ready) {
                await write(attempt);
            }
        } catch (error) {
            for (const { record, prior } of records) {
                await publish(context, handed, record, prior);
            }
            throw error;
        }
        records.push(...plan.records.filter((attempt) => attempt.checking === true));
    };
    const before = async (act: Act): Promise<void> => {
        const name = act.exact?.name;
        if (name === undefined) {
            return;
        }
        let attempt = records.find((one) => one.record.plugin === act.plugin);
        if (attempt === undefined) {
            const later = plan.records.find(
                (one) => one.record.plugin === act.plugin && one.deferred === true,
            );
            if (later === undefined) {
                return;
            }
            attempt = stage(later, await inventoryOf(context, machine, later.record.way));
            await write(attempt);
        }
        const { record } = attempt;
        if (record.pending?.includes(name) === true) {
            transition(record, await inventoryOf(context, machine, record.way), {
                kind: 'check',
                names: [name],
            });
        }
    };
    return { before, begun, records };
}
