import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { providerOf, sameName } from '../domain/providers/registry.ts';
import { renewedBeside } from './alongside.ts';
import type { Beside } from './alongside.ts';
import { besideOf, whyBeside } from './beside.ts';
import type { Exact } from './exact.ts';
import { copyOf } from './identity.ts';
import type { Act } from './planning.ts';
import { recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { whyLeft } from './receipts.ts';
import type { LeftCopy } from './receipts.ts';
import type { Why } from './saying.ts';

// value: the record of another plugin whose receipt is the one of the copy there now, none when no receipt matches it.
export async function holderAmong(
    context: Context,
    machine: Machine,
    records: readonly Install[],
    { name, plugin, way }: { readonly name: string; readonly plugin: string; readonly way: string },
): Promise<Install | undefined> {
    const holds = (one: Install) =>
        one.receipts?.find((receipt) => sameName(way, receipt.name, name))?.copy;
    const rows = records.filter(
        (one) => one.plugin !== plugin && one.way === way && holds(one) !== undefined,
    );
    const now = rows.length === 0 ? undefined : await copyOf(context, machine, way, name);
    return rows.find((one) => holds(one) === now);
}

// invariant: a package several plugins name has one receipt, on the record of the plugin that brought it. An update
// asked by another of them renews that receipt where it is, and only while it still matches the copy being updated.
async function holderOf(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    record: Install,
    { name, way }: Pick<Exact, 'name' | 'way'>,
): Promise<Install | undefined> {
    if (record.receipts?.some((receipt) => sameName(way, receipt.name, name)) === true) {
        return undefined;
    }
    const all = await recordsOf(context, at.handed, at.machine);
    return await holderAmong(context, at.machine, all, { name, plugin: record.plugin, way });
}

// value: the receipts of the copies a command just brought besides those of its own record, each renewed on the record
// that holds it: the package it names, held by another plugin (`holder`), and what moved with it (`beside`).
export async function renewed(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    records: Map<string, Install>,
    given: {
        readonly beside: readonly Beside[];
        readonly done: Ran;
        readonly exact: Exact | undefined;
        readonly holder: Install | undefined;
    },
): Promise<void> {
    const { beside, done, exact, holder } = given;
    const own = holder === undefined || exact === undefined ? [] : [{ exact, row: holder }];
    await renewedBeside(context, at, records, { beside: [...own, ...beside], done });
}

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
    const mine = await whyLeft(context, at.machine, record, name);
    const holder = mine === undefined ? undefined : await holderOf(context, at, record, exact);
    const why =
        mine === undefined || holder !== undefined
            ? await besideOf(context, at.machine, exact)
            : await whyBeside(context, at.machine, exact.way, mine);
    if (why !== undefined) {
        return { left: { name, plugin, way: record.way, why } };
    }
    return holder === undefined ? {} : { holder };
}

// value: why an update would leave a copy Spwn recorded, as the machine says it now and with no manager asked for a
// version; none for a copy it would move, of its plugin or of the plugin that holds the package.
export async function leftNow(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    record: Install,
    name: string,
): Promise<undefined | Why> {
    const { way } = record;
    const now = await whyLeft(context, at.machine, record, name);
    const why = await whyBeside(context, at.machine, way, now);
    return why !== undefined && (await holderOf(context, at, record, { name, way })) === undefined
        ? why
        : undefined;
}

// invariant: a manager that lists its own globals may be gone with its receipts, or hold a copy that is no longer
// Spwn's. What an update would leave whole is known before that manager is asked for a version, so it is said as left,
// never as a package the manager does not hold.
export async function owned(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    records: readonly Install[],
): Promise<{ readonly records: readonly Install[]; readonly left: readonly LeftCopy[] }> {
    const mine: Install[] = [];
    const left: LeftCopy[] = [];
    for (const record of records) {
        const { names, plugin, way } = record;
        const copies: LeftCopy[] = [];
        for (const name of providerOf(way)?.globals === undefined ? [] : names) {
            const why = await leftNow(context, at, record, name);
            if (why !== undefined) {
                copies.push({ name, plugin, way, why });
            }
        }
        if (copies.length > 0 && copies.length === names.length) {
            left.push(...copies);
        } else {
            mine.push(record);
        }
    }
    return { left, records: mine };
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
