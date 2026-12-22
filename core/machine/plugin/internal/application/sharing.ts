import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import type { Exact } from './exact.ts';
import { recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { copyOf, installedBy } from './receipts.ts';
import { after } from './settling.ts';

// invariant: a package several plugins name has one receipt, on the record of the plugin that brought it. An update
// asked by another of them renews that receipt where it is, and only while it still matches the copy being updated.
export async function holderOf(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    record: Install | undefined,
    exact: Exact | undefined,
): Promise<Install | undefined> {
    if (record === undefined || exact === undefined) {
        return undefined;
    }
    const { name, way } = exact;
    const holds = (one: Install) => one.receipts?.find((receipt) => receipt.name === name)?.copy;
    if (holds(record) !== undefined) {
        return undefined;
    }
    const all = await recordsOf(context, at.handed, at.machine);
    const rows = all.filter(
        (one) => one.plugin !== record.plugin && one.way === way && holds(one) !== undefined,
    );
    const now = rows.length === 0 ? undefined : await copyOf(context, at.machine, way, name);
    return rows.find((one) => holds(one) === now);
}

// value: the receipt of the copy an update just brought, renewed on the record of the plugin that holds it.
export async function renewed(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    records: Map<string, Install>,
    given: {
        readonly done: Ran;
        readonly exact: Exact | undefined;
        readonly holder: Install | undefined;
    },
): Promise<void> {
    const { done, exact, holder } = given;
    if (holder === undefined || exact === undefined || !installedBy(exact, done, true)) {
        return;
    }
    const row = await after(context, at, holder, { capture: true, exact });
    if (records.has(holder.plugin)) {
        records.set(holder.plugin, row);
    }
}
