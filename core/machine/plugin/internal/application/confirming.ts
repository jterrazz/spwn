import type { Machine } from '../../../../extension/machine.ts';
import { isGiven, isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { writes } from '../../../../kernel/step/step.ts';
import type { Changed, Install } from '../../contract/documents.ts';
import { unsure, withReceipts } from '../domain/record.ts';
import { copyOf } from './identity.ts';
import { listing } from './listed.ts';
import type { Act, Planned } from './planning.ts';
import { recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { heldBy } from './receipts.ts';
import type { LeftCopy } from './receipts.ts';
import { doneOf } from './running.ts';
import { saidLeft } from './saying.ts';
import { save } from './settling.ts';

// value: a copy a record from before receipts says Spwn installed, as it stands now.
type Claim = LeftCopy & { readonly copy: string; readonly version: string };

// value: the one act that asks a person whether those copies are still Spwn's, none when there is no such copy, and the
// copies it names.
export type Confirming = { readonly acts: readonly Act[]; readonly claims: readonly Claim[] };

// value: what a person's word did: the act that ran, what was left, and the records a plan carries, with their receipts.
export type Agreed = {
    readonly begun: readonly Install[];
    readonly left: readonly string[];
    readonly ran: readonly Act[];
};

type At = { readonly handed: Handed; readonly machine: Machine };

// value: the copies the records of the plugins a plan needs hold from before receipts.
export function waiting(
    records: readonly Install[],
    needed: readonly string[],
): readonly LeftCopy[] {
    return records.flatMap((record) =>
        record.way === 'script' || !needed.includes(record.plugin)
            ? []
            : unsure(record).map((name) => ({
                  name,
                  plugin: record.plugin,
                  way: record.way,
                  why: 'unsure' as const,
              })),
    );
}

// value: the version a manager holds a name at now, none when it cannot say one.
async function versionOf(
    context: Context,
    machine: Machine,
    one: LeftCopy,
    copy: string,
): Promise<string | undefined> {
    if (one.way === 'apt') {
        return copy.split('\n')[0];
    }
    const kind = one.way === 'cask' ? '--cask' : '--formula';
    const said = await listing(
        context,
        machine,
        'brew',
        'list',
        '--versions',
        kind,
        one.name,
    ).catch(() => '');
    const [name, ...versions] = said.trim().split(/\s+/u);
    return name === one.name && versions.length > 0 ? versions.join(' ') : undefined;
}

// invariant: a record from before receipts says that Spwn installed a copy, and cannot say that the copy there now is
// that one. By day one step names each, with the version it stands at, for a person to say so; its command does nothing
// and carries the identity of each copy, so another copy is another plan. A copy that cannot be read is not named.
export async function confirming(
    context: Context,
    machine: Machine,
    records: readonly Install[],
    needed: readonly string[],
): Promise<Confirming> {
    const claims: Claim[] = [];
    for (const one of isWithheld(context) ? [] : waiting(records, needed)) {
        const copy = await copyOf(context, machine, one.way, one.name);
        const version =
            copy === undefined ? undefined : await versionOf(context, machine, one, copy);
        if (copy !== undefined && version !== undefined) {
            claims.push({ ...one, copy, version });
        }
    }
    const [first] = claims;
    if (first === undefined) {
        return { acts: [], claims };
    }
    const names = claims.map((one) => `${one.name} ${one.version} (${one.way})`).join(', ');
    const does = `Spwn installed these before it kept receipts: ${names}. Confirm that they are still its copies, and it will update them again, and never remove them`;
    const run = claims.map((one) => `${one.way}:${one.name}:${one.copy.replaceAll('\n', ':')}`);
    return {
        acts: [{ fetched: false, plugin: first.plugin, step: writes(does, ['true', ...run]) }],
        claims,
    };
}

// invariant: on a person's word alone each copy named is read again and, still the one the plan named, gets a receipt
// that lets Spwn update it and never remove it, since a person may have put it there. Nothing else changes.
export async function confirmed(
    context: Context,
    { handed, machine }: At,
    { acts, claims }: Confirming,
    records: readonly Install[],
): Promise<Agreed> {
    if (claims.length === 0 || !isGiven(context)) {
        return { begun: records, left: await saidLeft(context, machine, claims), ran: [] };
    }
    const rows = new Map<string, Install>();
    const left: LeftCopy[] = [];
    const now = await recordsOf(context, handed, machine);
    for (const claim of claims) {
        const { copy, name, plugin, way } = claim;
        const row = rows.get(plugin) ?? now.find((one) => one.plugin === plugin && one.way === way);
        const there = await copyOf(context, machine, way, name);
        if (row === undefined || there !== copy) {
            left.push({ name, plugin, way, why: there === undefined ? 'unreadable' : 'changed' });
            continue;
        }
        const receipt = { confirmed: true, copy, name };
        const before = heldBy(row);
        rows.set(plugin, withReceipts({ ...row, before }, [...(row.receipts ?? []), receipt]));
    }
    for (const row of rows.values()) {
        await save(context, handed, row);
    }
    const begun = records.map((record) => {
        const row = rows.get(record.plugin);
        return row?.way === record.way ? withReceipts(record, row.receipts ?? []) : record;
    });
    return {
        begun,
        left: await saidLeft(context, machine, left),
        ran: rows.size === 0 ? [] : acts,
    };
}

// value: the answer of an install, with the act a person's word ran first, what it left, and the copies of a person its
// steps replaced or took into use (`besides`): a plan can be skipped, and the answer is what remains.
export function withAgreed(
    changed: Changed,
    { besides = [], left, ran }: Agreed & Pick<Planned, 'besides'>,
): Changed {
    const notices = [...besides.map((one) => one.says), ...(changed.notices ?? []), ...left];
    return {
        ...changed,
        steps: [...ran.map(doneOf), ...changed.steps],
        ...(notices.length === 0 ? {} : { notices }),
    };
}
