import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { recordUnwritten } from '../../contract/modes.ts';
import { kept } from '../domain/record.ts';
import { recordOf } from './planning.ts';
import { heldOf } from './reading.ts';
import type { Handed } from './reading.ts';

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
    try {
        await handed.records.put(context, { ...record, added: left.added });
    } catch (error) {
        throw recordUnwritten.because(record.plugin, error);
    }
}

// invariant: after the manager ran, however it ended, each record is read against the machine again and written whole
// with what it holds now. An install whose names the machine holds none of is forgotten, and so is a removal that
// left none of what its install added. A script's install is kept once its script ran to its end, and forgotten
// otherwise, so the next install runs it again.
export async function settle(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: Settling,
): Promise<void> {
    for (const record of given.records) {
        if (record.way !== 'script' || given.removal) {
            await settledOne(context, handed, machine, { ...given, record });
        } else if (!given.finished(record.plugin)) {
            await forgotten(context, handed, machine, record);
        }
    }
}
