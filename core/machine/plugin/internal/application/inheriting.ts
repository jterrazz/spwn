import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { sameName } from '../domain/providers/registry.ts';
import { withReceipts } from '../domain/record.ts';
import type { Receipt } from '../domain/record.ts';
import { recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { heldBy } from './receipts.ts';

// value: a record that leaves with receipts of packages other plugins need, as those plugins' records take them.
export type Inherited = {
    readonly heirs: readonly Install[];
    // value: whether every receipt found a record to go to, so the one that leaves can be forgotten.
    readonly whole: boolean;
};

type Heirs = Map<string, Install>;

// value: a record with the version another holds a package at, which its receipt does not say.
function versioned(heir: Install, leaving: Install, name: string): Install {
    const same = (one: { readonly name: string }) => sameName(heir.way, one.name, name);
    const held = leaving.versions?.find(same);
    const others = (heir.versions ?? []).filter((one) => !same(one));
    return held === undefined ? heir : { ...heir, versions: [...others, { ...held, name }] };
}

// value: a receipt on the record of the first plugin that needs its package, under the name that plugin gives it; whether
// there was one.
function handed(
    heirs: Heirs,
    rows: readonly Install[],
    leaving: Install,
    receipt: Receipt,
): boolean {
    const same = (one: string) => sameName(leaving.way, one, receipt.name);
    const row = rows.find((one) => one.names.some(same));
    const name = row?.names.find(same);
    if (row === undefined || name === undefined) {
        return false;
    }
    const heir = heirs.get(row.plugin) ?? row;
    const { receipts = [] } = heir;
    if (!receipts.some((one) => one.name === name)) {
        const before = heldBy(heir).filter((one) => one !== name);
        const next = { ...versioned(heir, leaving, name), before };
        heirs.set(heir.plugin, withReceipts(next, [...receipts, { ...receipt, name }]));
    }
    return true;
}

// value: the heirs that said a package was there before them, which the record that leaves cannot say.
function doubted(heirs: Heirs, rows: readonly Install[], unsure: readonly string[]): void {
    for (const row of rows) {
        const heir = heirs.get(row.plugin) ?? row;
        const theirs = heldBy(heir);
        const before = theirs.filter((name) => !unsure.includes(name));
        if (before.length < theirs.length) {
            heirs.set(heir.plugin, { ...heir, before });
        }
    }
}

// invariant: a receipt passes to the record of a plugin that names the same package by the same manager, read as it
// stands when the removal settles, and never over a receipt that record holds. The heirs are written before the record
// that leaves is forgotten. Cut between the two, both name the same copy, and the next removal passes it on again.
export async function inherited(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    leaving: Install,
    removing: readonly string[],
): Promise<Inherited> {
    const { plugin, receipts = [], way } = leaving;
    const known = new Set([...heldBy(leaving), ...receipts.map((one) => one.name)]);
    const unsure = leaving.names.filter((name) => !known.has(name));
    if (way === 'script' || (receipts.length === 0 && unsure.length === 0)) {
        return { heirs: [], whole: true };
    }
    const rows = await recordsOf(context, at.handed, at.machine);
    const others = rows.filter(
        (one) => one.plugin !== plugin && !removing.includes(one.plugin) && one.way === way,
    );
    const heirs: Heirs = new Map();
    const found = receipts.map((receipt) => handed(heirs, others, leaving, receipt));
    doubted(heirs, others, unsure);
    return { heirs: [...heirs.values()], whole: !found.includes(false) };
}
