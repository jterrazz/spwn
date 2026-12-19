import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Changed, Install } from '../../contract/documents.ts';
import { recordUnwritten } from '../../contract/modes.ts';
import { begin, kept } from '../domain/record.ts';
import type { Exact } from './exact.ts';
import { heldOf, inventoryOf } from './held.ts';
import { recordOf } from './planning.ts';
import type { Act, Progress } from './planning.ts';
import type { Handed } from './reading.ts';
import { finished } from './running.ts';
import type { Carried } from './running.ts';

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
    const { known } = await inventoryOf(context, machine, to.way, to.names);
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

async function written(context: Context, handed: Handed, record: Install): Promise<void> {
    try {
        await handed.records.put(context, record);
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

type Settling = {
    readonly progress?: ReadonlyMap<string, Progress> | undefined;
    readonly records: readonly Install[];
    readonly removal: boolean;
    readonly finished: (plugin: string) => boolean;
    readonly ran: Ran;
};

// invariant: one record read against the machine again: forgotten when nothing it names or added is held, else
// written with what it added that the machine holds now. An interrupted install with only some packages held
// stays begun with those names alone, so the next plan can finish it without claiming the owner's packages.
async function settledOne(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: Settling & { readonly record: Install },
): Promise<void> {
    const { record } = given;
    let held: (name: string) => boolean;
    try {
        held = await heldOf(context, machine, record.way, [...record.added, ...record.names]);
    } catch (error) {
        throw recordUnwritten.because(record.plugin, error);
    }
    const left = kept(recordOf(record), held);
    if (given.removal ? left.added.length === 0 : !record.names.some(held)) {
        await forgotten(context, handed, machine, record);
        return;
    }
    const next = settledRecord(record, left.added, versionsOf(record, given.ran, held));
    const required = given.progress?.get(record.plugin)?.required ?? record.names;
    if (!given.removal && !required.every(held)) {
        await written(context, handed, { ...next, begun: true, names: record.names.filter(held) });
        return;
    }
    await written(context, handed, next);
}

// invariant: the records of a plan are written begun before its first step, each one that cannot be written refusing it.
export async function put(
    context: Context,
    handed: Handed,
    records: readonly Install[],
): Promise<void> {
    for (const record of records) {
        try {
            await handed.records.put(context, record);
        } catch (error) {
            throw recordUnwritten.because(record.plugin, error);
        }
    }
}

// invariant: after the manager ran, however it ended, each record is read against the machine again and written whole
// with what it holds now, still begun for a partial install. An install whose names the machine holds none of is forgotten, and so is a
// removal that left none of what its install added. A script's install is settled once its script ran to its end,
// and otherwise stays begun as it was written before the first step, so the next plan runs it again (`judged`) and
// never reads its `installed-if: { path }` in its place: a path a script that failed midway left on the machine never stands for
// the script having run.
export async function settle(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: Settling,
): Promise<void> {
    for (const record of given.records) {
        if (record.way !== 'script' || given.removal) {
            await settledOne(context, handed, machine, { ...given, record });
        } else if (given.finished(record.plugin)) {
            await written(context, handed, settledRecord(record, record.added, record.versions));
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
                held = await heldOf(context, machine, record.way, record.names);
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

// invariant: an install whose guard was killed reads nothing of the machine and stays begun; its record only loses
// new names no step of the plan began to install, which no manager was asked for, so a removal never takes one the
// owner installed after. A record that cannot be written so is left as it was written before the plan, wider.
export async function cut(
    context: Context,
    handed: Handed,
    given: {
        readonly records: readonly Install[];
        readonly acts: readonly Act[];
        readonly progress?: ReadonlyMap<string, Progress> | undefined;
        readonly ran: number;
    },
): Promise<void> {
    const started = given.acts.slice(0, given.ran + 1);
    for (const record of given.records) {
        const prior = given.progress?.get(record.plugin)?.prior ?? [];
        const asked = (name: string): boolean =>
            prior.includes(name) ||
            started.some(
                (act) =>
                    act.plugin === record.plugin &&
                    (act.exact?.name === name ||
                        act.later?.name === name ||
                        act.step.run().includes(name)),
            );
        await handed.records
            .put(context, { ...record, added: record.added.filter(asked) })
            .catch(() => undefined);
    }
}

// value: what a plan answers: what ran, or, a step failed, the failure; the record of an install whose guard was
// killed stays begun, holding what the steps begun may have added, and that of a removal is left as it was.
export async function settled(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: {
        readonly acts: readonly Act[];
        readonly progress?: ReadonlyMap<string, Progress> | undefined;
        readonly carried: Carried;
        readonly records: readonly Install[];
        readonly removal: boolean;
    },
): Promise<Changed> {
    const { carried } = given;
    if (carried.unsupervised && !given.removal) {
        await cut(context, handed, {
            acts: given.acts,
            progress: given.progress,
            ran: carried.changed.steps.length,
            records: given.records,
        });
    }
    if (!carried.unsupervised) {
        try {
            await settle(context, handed, machine, {
                finished: finished(given.acts, carried.changed),
                ran: carried.ran,
                progress: given.progress,
                records: given.records,
                removal: given.removal,
            });
        } catch (error) {
            if (carried.failed === undefined) {
                throw error;
            }
        }
    }
    if (carried.failed !== undefined) {
        throw carried.failed;
    }
    return carried.changed;
}
