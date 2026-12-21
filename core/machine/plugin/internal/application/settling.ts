import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Changed, Install } from '../../contract/documents.ts';
import { recordUnwritten } from '../../contract/modes.ts';
import { kept } from '../domain/record.ts';
import { recordOf } from './beginning.ts';
import type { Exact } from './exact.ts';
import type { Inventory } from './held.ts';
import { heldOf, inventories } from './held.ts';
import type { Handed } from './reading.ts';
import { finished } from './running.ts';
import type { Carried } from './running.ts';
import { written } from './starting.ts';
import type { Plan } from './starting.ts';

async function forgotten(
    context: Context,
    handed: Handed,
    machine: Machine,
    record: Install,
): Promise<void> {
    try {
        await handed.records.forget(context, machine.name(), record.plugin);
    } catch (error) {
        throw recordUnwritten.because(record.plugin, error);
    }
}

// value: the version each name of each plugin was read at once its step ran: the version a step that ran to its end
// asked its manager for, a deferred one at the version its manager answered at the carry, the last of a name kept.
export type Ran = readonly { readonly plugin: string; readonly exact?: Exact | undefined }[];

function ranAt(ran: Ran, plugin: string): ReadonlyMap<string, string> {
    const at = new Map<string, string>();
    for (const act of ran) {
        if (act.plugin === plugin && act.exact !== undefined) {
            at.set(act.exact.name, act.exact.version);
        }
    }
    return at;
}

// invariant: a record's versions are those read after its steps ran, for the names the machine holds then: a name a
// step of this carry asked is at the version it ran at, another keeps the version its record held, and a name the
// machine no longer holds keeps none.
function versionsOf(
    record: Install,
    ran: Ran,
    held: (name: string) => boolean,
): readonly { readonly name: string; readonly version: string }[] {
    const now = ranAt(ran, record.plugin);
    const before = new Map((record.versions ?? []).map((one) => [one.name, one.version]));
    return record.names.filter(held).flatMap((name) => {
        const version = now.get(name) ?? before.get(name);
        return version === undefined ? [] : [{ name, version }];
    });
}

// value: a record as a settle writes it, no longer begun.
function settledRecord(
    record: Install,
    added: readonly string[],
    versions: readonly { readonly name: string; readonly version: string }[] | undefined,
): Install {
    return {
        added,
        machine: record.machine,
        names: record.names,
        plugin: record.plugin,
        source: record.source,
        way: record.way,
        ...(versions === undefined || versions.length === 0 ? {} : { versions }),
    };
}

type Settling = Plan & {
    readonly removal: boolean;
    readonly carried: Carried;
};

// invariant: only a step that actually started can create a new claim, even when the
// manager raised an error. A retry never forfeits a claim from an earlier attempt.
function reached(record: Install, given: Settling): Install {
    const prior = given.progress?.get(record.plugin)?.prior?.added ?? [];
    const started = given.carried.started.filter((act) => act.plugin === record.plugin);
    const added = record.added.filter(
        (name) => prior.includes(name) || started.some((act) => act.exact?.name === name),
    );
    if (added.length === record.added.length) {
        return record;
    }
    const names = record.names.filter(
        (name) => !record.added.includes(name) || added.includes(name),
    );
    return { ...record, added, names };
}

// invariant: removal can only shrink ownership. Only installation can certify
// completion, and only from the current requirements and the final inventory.
function settledOne(given: Settling, record: Install, inventory: Inventory): Install | undefined {
    if (record.names.length === 0) {
        return undefined;
    }
    const { installed, present, known } = inventory;
    const left = kept(recordOf(record), given.removal ? present : known);
    const next = settledRecord(
        record,
        left.added,
        versionsOf(record, given.carried.ran, installed),
    );
    const names = record.names.filter(
        (name) => !record.added.includes(name) || left.added.includes(name),
    );
    if (given.removal) {
        if (left.added.length === 0) {
            return undefined;
        }
        const incomplete = record.begun === true || !record.added.every(installed);
        return incomplete ? { ...next, begun: true, names } : next;
    }
    const required = given.progress?.get(record.plugin)?.required ?? record.names;
    if (required.every(installed)) {
        return next;
    }
    return names.length > 0 ? { ...next, begun: true, names } : undefined;
}

async function reconcile(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: Settling,
): Promise<void> {
    const { carried, removal } = given;
    const records = removal ? given.records : given.records.map((record) => reached(record, given));
    if (carried.unsupervised) {
        await narrow(context, handed, given, records);
        return;
    }
    const snapshot = inventories(context, machine);
    try {
        for (const record of records) {
            const inventory = await snapshot(record.way);
            for (const name of record.names) {
                inventory.known(name);
            }
        }
    } catch (error) {
        await narrow(context, handed, given, records);
        throw error;
    }
    const complete = finished(given.acts, carried.changed);
    for (const record of records) {
        if (record.way !== 'script' || removal) {
            const next = settledOne(given, record, await snapshot(record.way));
            await (next === undefined
                ? forgotten(context, handed, machine, record)
                : written(context, handed, next));
        } else if (complete(record.plugin)) {
            await written(context, handed, settledRecord(record, record.added, record.versions));
        }
    }
}

async function narrow(
    context: Context,
    handed: Handed,
    plan: Plan,
    records: readonly Install[],
): Promise<void> {
    for (const [index, record] of records.entries()) {
        if (record.names.length === 0) {
            await handed.records.forget(context, record.machine, record.plugin);
        } else if (plan.records[index] !== record) {
            await written(context, handed, record);
        }
    }
}

// invariant: an update keeps every record as it is but for its versions: once its manager ran, however it ended, each
// record it planned a step for is read against the machine again and written with the version each name it holds was
// updated to, a name no longer held with none (`versionsOf`); a guard of an admin step killed reads nothing of the
// machine and writes nothing.
export async function reversioned(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: { readonly records: readonly Install[]; readonly ran: Ran },
): Promise<void> {
    for (const record of given.records) {
        if (record.way !== 'script') {
            let held: (name: string) => boolean;
            try {
                held = await heldOf(context, machine, record.way);
            } catch (error) {
                throw recordUnwritten.because(record.plugin, error);
            }
            const versions = versionsOf(record, given.ran, held);
            await written(context, handed, {
                ...settledRecord(record, record.added, versions),
                ...(record.begun === true ? { begun: true } : {}),
            });
        }
    }
}

export async function settled(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: Settling,
): Promise<Changed> {
    const { carried } = given;
    try {
        await reconcile(context, handed, machine, given);
    } catch (error) {
        throw carried.failed ?? error;
    }
    if (carried.failed !== undefined) {
        throw carried.failed;
    }
    return carried.changed;
}
