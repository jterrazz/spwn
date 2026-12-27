import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import type { Receipt } from '../domain/record.ts';
import { copyOf } from './identity.ts';
import { heldBy } from './receipts.ts';

// value: the copies of a plugin by a manager its record does not name: those a move began to install, or left behind.
export type Copies = NonNullable<Install['elsewhere']>[number];

function among(copies: Copies, kept: (name: string) => boolean): Copies {
    return {
        ...copies,
        names: copies.names.filter(kept),
        receipts: copies.receipts.filter((one) => kept(one.name)),
    };
}

// value: a record that speaks only of the copies its own manager holds.
export function alone(record: Install): Install {
    const { elsewhere, ...rest } = record;
    return elsewhere === undefined ? record : rest;
}

// value: a record with the copies of one manager replaced by those given, and no field once none is left.
export function besides(record: Install, copies: Copies): Install {
    const { elsewhere = [], ...rest } = record;
    const next = [...elsewhere.filter((one) => one.way !== copies.way), copies].filter(
        (one) => one.names.length > 0,
    );
    return next.length === 0 ? rest : { ...rest, elsewhere: next };
}

// value: the copies of the old manager a move leaves until it removes them, without the ones Spwn never installed.
export function leaving(old: Install, kept: (name: string) => boolean): Copies {
    const theirs = heldBy(old);
    return among(
        { names: old.names, receipts: [...(old.receipts ?? [])], way: old.way },
        (name) => !kept(name) && !theirs.includes(name),
    );
}

// value: what a record still says of the copies of a manager once the names given were removed.
export function without(record: Install, way: string, gone: ReadonlySet<string>): Install {
    const copies = record.elsewhere?.find((one) => one.way === way);
    return copies === undefined
        ? record
        : besides(
              record,
              among(copies, (name) => !gone.has(name)),
          );
}

// invariant: a copy found again is Spwn's only while its receipt still matches. Without one, a move that was cut may
// have installed it or the person may have, so nothing claims it and nothing calls it older than the plugin.
export async function foundAgain(
    context: Context,
    machine: Machine,
    old: Install,
    given: { readonly way: string; readonly present: readonly string[] },
): Promise<{ readonly receipts: readonly Receipt[]; readonly says: readonly string[] }> {
    const { present, way } = given;
    const copies = old.elsewhere?.find((one) => one.way === way);
    const receipts: Receipt[] = [];
    const says: string[] = [];
    for (const name of present.filter((one) => copies?.names.includes(one) === true)) {
        const receipt = copies?.receipts.find((one) => one.name === name);
        const now = receipt && (await copyOf(context, machine, way, name));
        if (receipt !== undefined && now === receipt.copy) {
            receipts.push(receipt);
            says.push(`${old.plugin}: found ${name} by ${way} again, which Spwn installed earlier`);
        } else {
            says.push(
                `${old.plugin}: found ${name} by ${way} again after an unfinished move. Spwn does not know who installed this copy, so a removal leaves it`,
            );
        }
    }
    return { receipts, says };
}
