import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { recordUnwritten } from '../../contract/modes.ts';
import { begin, kept } from '../domain/record.ts';
import { recordOf } from './planning.ts';
import type { Act } from './planning.ts';
import { heldOf } from './reading.ts';
import type { Handed } from './reading.ts';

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
    const begun = begin(to.plugin, to.names, await heldOf(context, machine, to.way, to.names));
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

// value: a record as a settle writes it, no longer begun.
function settledRecord(record: Install, added: readonly string[]): Install {
    return {
        added,
        machine: record.machine,
        names: record.names,
        plugin: record.plugin,
        source: record.source,
        way: record.way,
        ...(record.body === undefined ? {} : { body: record.body }),
        ...(record.versions === undefined ? {} : { versions: record.versions }),
    };
}

type Settling = {
    readonly records: readonly Install[];
    readonly removal: boolean;
    readonly finished: (plugin: string) => boolean;
};

// invariant: one record read against the machine again: forgotten when nothing it names or added is held, else
// written with what it added that the machine holds now.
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
    await written(context, handed, settledRecord(record, left.added));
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
// with what it holds now, no longer begun. An install whose names the machine holds none of is forgotten, and so is a
// removal that left none of what its install added. A script's install is kept once its script ran to its end, and
// forgotten otherwise, so the next install runs it again.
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
            await written(context, handed, settledRecord(record, record.added));
        } else {
            await forgotten(context, handed, machine, record);
        }
    }
}

// invariant: an install whose guard was killed reads nothing of the machine and stays begun; its record only loses
// the names no step of the plan began to install, which no manager was asked for, so a removal never takes one the
// owner installed after. A record that cannot be written so is left as it was written before the plan, wider.
export async function cut(
    context: Context,
    handed: Handed,
    given: {
        readonly records: readonly Install[];
        readonly acts: readonly Act[];
        readonly ran: number;
    },
): Promise<void> {
    const started = given.acts.slice(0, given.ran + 1);
    for (const record of given.records) {
        const asked = (name: string): boolean =>
            started.some(
                (act) =>
                    act.plugin === record.plugin &&
                    (act.exact?.name === name || act.step.run().includes(name)),
            );
        await handed.records
            .put(context, { ...record, added: record.added.filter(asked) })
            .catch(() => undefined);
    }
}
