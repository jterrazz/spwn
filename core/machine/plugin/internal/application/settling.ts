import type { Carried as Done } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Changed, Install } from '../../contract/documents.ts';
import { recordUnwritten, stepFailed } from '../../contract/modes.ts';
import { providerOf, sameName } from '../domain/providers/registry.ts';
import { withReceipts } from '../domain/record.ts';
import { keptBy } from '../domain/taken.ts';
import { takesNone } from './beside.ts';
import type { Exact } from './exact.ts';
import { inventoryOf } from './held.ts';
import { copyOf } from './identity.ts';
import { inherited } from './inheriting.ts';
import type { Act, Notice } from './planning.ts';
import type { Handed } from './reading.ts';
import { leftBecause } from './receipts.ts';
import type { LeftCopy } from './receipts.ts';
import type { Carried, Execution } from './running.ts';
import { reasonOf, saidLeft } from './saying.ts';
import { simulated } from './simulated.ts';

export async function save(
    context: Context,
    handed: Handed,
    record: Install,
    forget = false,
): Promise<void> {
    try {
        await (forget
            ? handed.records.forget(context, record.machine, record.plugin)
            : handed.records.put(context, record));
    } catch (error) {
        throw recordUnwritten.because(record.plugin, error);
    }
}

export async function put(
    context: Context,
    handed: Handed,
    records: readonly Install[],
): Promise<void> {
    for (const record of records) {
        if (record.begun === true) {
            await save(context, handed, record);
        }
    }
}

// invariant: an old copy goes only while the one that takes its place stands, read last before its removal.
async function replaced(
    context: Context,
    machine: Machine,
    { instead, record }: NonNullable<Act['taking']>,
): Promise<void> {
    if (instead === undefined) {
        return;
    }
    const { installed } = await inventoryOf(context, machine, instead.way);
    const gone = instead.names.filter((name) => !installed(name));
    if (gone.length > 0) {
        throw stepFailed.of(
            `${record.plugin}: ${gone.join(', ')} by ${instead.way} is no longer on the machine`,
        );
    }
}

// invariant: the last check belongs to this command. A changed member stops the entire approved batch, and so does a
// package that came to need one since the plan. An update brings one copy, on the record that holds its receipt
// (`holder`, none for the record itself). The answer says which copies this command alone can have brought.
export async function before(
    context: Context,
    machine: Machine,
    act: Act,
    {
        holder,
        record,
        update,
    }: Readonly<Record<'holder' | 'record', Install | undefined>> & {
        readonly update: boolean;
    },
): Promise<(one: Act) => boolean> {
    if (act.taking) {
        if (act.taking.record.way === 'apt') {
            const { along = [], names, record: held } = act.taking;
            const planned = async (wider: readonly string[]) =>
                await Promise.resolve(wider.every((one) => along.includes(one)));
            await simulated(context, machine, { record: held, taken: names }, planned).catch(
                (error: unknown) => {
                    throw stepFailed.because(
                        `${act.plugin}: left the packages of this step`,
                        error,
                    );
                },
            );
        }
        if (providerOf(act.taking.record.way)?.globals !== undefined) {
            await inventoryOf(context, machine, act.taking.record.way);
        }
        for (const name of act.taking.names) {
            const why = await leftBecause(context, machine, act.taking.record, name);
            if (why !== undefined) {
                throw stepFailed.of(`${act.plugin}: left ${name}, ${reasonOf(why)}`);
            }
        }
        await replaced(context, machine, act.taking);
    }
    if (!act.exact || !record) {
        return () => false;
    }
    if (update) {
        return (one) => holder === undefined && one === act;
    }
    const { way } = act.exact;
    const now = await inventoryOf(context, machine, way);
    await takesNone(context, machine, act.plugin, act.exact);
    return ({ exact, fresh }) =>
        exact?.way === way && fresh !== false && !now.known(exact.name, exact.version);
}

// invariant: take the identity at the end of the successful command. Never adopt a later sighting at settlement.
export async function after(
    context: Context,
    { handed, machine, update }: Pick<Execution, 'handed' | 'machine' | 'update'>,
    record: Install,
    { exact, capture }: { readonly exact: Exact; readonly capture: boolean },
): Promise<Install> {
    const { version } = exact;
    const name = record.names.find((one) => sameName(record.way, one, exact.name)) ?? exact.name;
    const versions = new Map([
        ...(record.versions ?? [])
            .filter((one) => !sameName(record.way, one.name, name))
            .map((one) => [one.name, one.version] as const),
        [name, version] as const,
    ]);
    const copy = capture ? await copyOf(context, machine, record.way, name) : undefined;
    const receipts = (record.receipts ?? []).filter(
        (one) => !sameName(record.way, one.name, name) || !capture,
    );
    if (copy !== undefined) {
        const old = record.receipts?.find((one) => one.name === name);
        receipts.push({
            name,
            copy,
            ...(update !== undefined && old?.confirmed === true ? { confirmed: true } : {}),
        });
    }
    const next = withReceipts(
        {
            ...record,
            versions: [...versions].map(([pkg, at]) => ({ name: pkg, version: at })),
        },
        receipts,
    );
    await save(context, handed, next);
    return next;
}

// invariant: a manager of several versions keeps one that another of its files asks for, and ends its removal well: the
// copy is looked for once more, and said when it stays.
export async function stayed(
    context: Context,
    machine: Machine,
    { plugin, taking }: Act,
): Promise<readonly LeftCopy[]> {
    const way = taking?.record.way ?? '';
    if (taking === undefined || providerOf(way)?.globals?.there === undefined) {
        return [];
    }
    const { known } = await inventoryOf(context, machine, way);
    const versionOf = (name: string) =>
        taking.record.versions?.find((one) => one.name === name)?.version;
    return taking.names
        .filter((name) => known(name, versionOf(name)))
        .map((name) => ({ name, plugin, way, why: 'asked' }));
}

async function verify(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    record: Install,
    given: Pick<Carried, 'left'> & { readonly failed: boolean },
): Promise<Error | undefined> {
    const { installed } = await inventoryOf(context, at.machine, record.way);
    const mine = given.left.filter((one) => one.plugin === record.plugin);
    const skipped = new Set(mine.map((one) => one.name));
    const absent = record.names.filter((name) => !installed(name) && !skipped.has(name));
    const previous = record.versions ?? [];
    const versions = previous.filter((one) => installed(one.name));
    const begun = record.begun === true;
    if (
        given.failed &&
        begun &&
        absent.length === record.names.length &&
        record.added.length === 0
    ) {
        await save(context, at.handed, record, true);
    } else if (begun || versions.length !== previous.length) {
        await save(context, at.handed, { ...record, begun: begun && absent.length > 0, versions });
    }
    return absent.length === 0
        ? undefined
        : stepFailed.of(`${record.plugin}: missing ${absent.join(', ')}`);
}

// invariant: a script that ran has its record written again, an update's too, so a record an older engine wrote with the
// whole address of its script is replaced by the one read, which holds none of what that address hides.
async function scripted(
    context: Context,
    handed: Handed,
    record: Install,
    changed: Changed,
): Promise<void> {
    if (changed.steps.some((step) => step.plugin === record.plugin)) {
        await save(context, handed, record.begun === true ? { ...record, begun: false } : record);
    }
}

type Removing = { readonly records: readonly Install[]; readonly notices: readonly Notice[] };

// invariant: the records that take over a receipt are written before the one that leaves is forgotten.
async function left(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    changed: Changed,
    { notices, records }: Removing,
): Promise<Changed> {
    const leaving = records.map((one) => one.plugin);
    for (const record of records) {
        const { heirs, whole } = await inherited(context, at, record, leaving);
        for (const heir of heirs) {
            await save(context, at.handed, heir);
        }
        await save(context, at.handed, record, whole);
    }
    const says = notices.map((one) => one.says);
    return says.length ? { ...changed, notices: says } : changed;
}

// value: the steps that ran, each by its words and what it answered.
export function ranOf(carried: Pick<Carried, 'changed' | 'outputs'>): readonly Done[] {
    return carried.changed.steps.map((step, at) => ({
        does: step.does,
        output: carried.outputs[at] ?? '',
    }));
}

// invariant: completion uses the whole method, including requirements with no step.
export async function settled(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    carried: Carried,
    removing?: Removing,
): Promise<Changed> {
    const { failed, changed } = carried;
    if (failed && (carried.unsupervised || removing)) {
        throw failed;
    }
    if (removing) {
        const kept = await saidLeft(context, at.machine, carried.left);
        const said = [...kept, ...keptBy(ranOf(carried))];
        const notices = [...removing.notices, ...said.map((says) => ({ plugin: '', says }))];
        return await left(context, at, changed, { ...removing, notices });
    }
    let failure = failed;
    for (const record of carried.records) {
        if (record.way === 'script') {
            await scripted(context, at.handed, record, changed);
        } else {
            const outcome = { failed: failed !== undefined, left: carried.left };
            const missing = await verify(context, at, record, outcome).catch((error: unknown) => {
                throw failed ?? error;
            });
            failure ??= missing;
        }
    }
    if (failure) {
        throw failure;
    }
    const says = [
        ...(await saidLeft(context, at.machine, carried.left)),
        ...keptBy(ranOf(carried)),
    ];
    return says.length ? { ...changed, notices: says } : changed;
}
