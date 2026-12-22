import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { withReceipts } from '../domain/record.ts';
import { recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { heldBy } from './receipts.ts';

// value: a record that leaves with receipts of packages other plugins need, as those plugins' records take them.
export type Inherited = {
    readonly heirs: readonly Install[];
    // value: whether every receipt found a record to go to, so the one that leaves can be forgotten.
    readonly whole: boolean;
};

// invariant: a receipt passes to the record of a plugin that names the same package by the same manager, read as it
// stands when the removal settles, and never over a receipt that record holds. The heirs are written before the record
// that leaves is forgotten: cut between the two, both name the same copy, and the next removal passes it on again.
export async function inherited(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    leaving: Install,
    removing: readonly string[],
): Promise<Inherited> {
    const receipts = leaving.receipts ?? [];
    if (receipts.length === 0) {
        return { heirs: [], whole: true };
    }
    const rows = await recordsOf(context, at.handed, at.machine);
    const heirs = new Map<string, Install>();
    let whole = true;
    for (const receipt of receipts) {
        const { name } = receipt;
        const row = rows.find(
            (one) =>
                one.plugin !== leaving.plugin &&
                !removing.includes(one.plugin) &&
                one.way === leaving.way &&
                one.names.includes(name),
        );
        const heir = row === undefined ? undefined : (heirs.get(row.plugin) ?? row);
        if (heir === undefined) {
            whole = false;
        } else if (!(heir.receipts ?? []).some((one) => one.name === name)) {
            heirs.set(
                heir.plugin,
                withReceipts({ ...heir, before: heldBy(heir).filter((one) => one !== name) }, [
                    ...(heir.receipts ?? []),
                    receipt,
                ]),
            );
        }
    }
    return { heirs: [...heirs.values()], whole };
}
