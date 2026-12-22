import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import type { Exact } from './exact.ts';
import type { Act, Notice } from './planning.ts';
import { recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { copyOf, installedBy, notUpdated } from './receipts.ts';
import { after } from './settling.ts';

// invariant: a package several plugins name has one receipt, on the record of the plugin that brought it. An update
// asked by another of them renews that receipt where it is, and only while it still matches the copy being updated.
async function holderOf(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    record: Install,
    exact: Exact,
): Promise<Install | undefined> {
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

// value: a copy an update leaves, by its plugin and its name, and what is said of it.
export type LeftCopy = Notice & { readonly name: string };

// invariant: an update takes the place of a copy, so it needs what a removal needs: a receipt that matches now, of its
// plugin or of the plugin that holds the package (`holder`). Every other copy, and one whose receipt cannot be read, is
// left. An act that names no package has no copy to leave.
export async function claimed(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    record: Install | undefined,
    { exact, plugin }: Act,
): Promise<{ readonly holder?: Install; readonly left?: LeftCopy }> {
    if (exact === undefined || record === undefined) {
        return {};
    }
    const { name } = exact;
    const why = await notUpdated(context, at.machine, record, name);
    if (why === undefined) {
        return {};
    }
    const holder = await holderOf(context, at, record, exact);
    return holder === undefined
        ? { left: { name, plugin, says: `${plugin}: left ${name}, ${why}` } }
        : { holder };
}

// value: the acts of an update that take the place of a copy Spwn installed, and the copies it leaves.
export async function rightful(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    records: readonly Install[],
    acts: readonly Act[],
): Promise<{ readonly acts: readonly Act[]; readonly left: readonly LeftCopy[] }> {
    const moving: Act[] = [];
    const copies: LeftCopy[] = [];
    for (const act of acts) {
        const record = records.find((one) => one.plugin === act.plugin);
        const { left } = await claimed(context, at, record, act);
        if (left === undefined) {
            moving.push(act);
        } else {
            copies.push(left);
        }
    }
    return { acts: moving, left: copies };
}
