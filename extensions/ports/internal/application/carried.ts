import { remember, strict, wire } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { unreadable } from '../../contract/ports.ts';
import { same } from '../domain/ports.ts';
import type { Entry } from '../domain/ports.ts';
import { entryDocument } from './table.ts';

// value: the history a Mac keeps the entries it serves for its guests in, its last word alone: each entry and the
// guest it proxies to, so the Mac's own beat takes back one whose guest is gone or moved.
export const carriedHistory = 'carried';

// value: one entry a Mac serves for a guest, and that guest's name.
export type Carried = { readonly entry: Entry; readonly guest: string };

const rowDocument = wire.document('', { guest: wire.text(), entry: entryDocument });

const carriedDocument = wire.document('', { carried: wire.list(rowDocument) });

export async function carriedOf(context: Context, mac: Machine): Promise<readonly Carried[]> {
    try {
        const said = await mac.history(context, carriedHistory);
        const last = said.at(-1);
        return last === undefined ? [] : strict(last, carriedDocument).carried;
    } catch (error) {
        throw unreadable.because(mac.name(), error);
    }
}

export async function keepCarried(
    context: Context,
    mac: Machine,
    carried: readonly Carried[],
): Promise<void> {
    try {
        await remember(context, mac, carriedHistory, { carried });
    } catch (error) {
        throw unreadable.because(mac.name(), error);
    }
}

// value: the rows with one entry of a guest added, or taken off, any row of the same guest and entry replaced.
export function carrying(
    carried: readonly Carried[],
    row: Carried,
    kept: boolean,
): readonly Carried[] {
    const others = carried.filter((one) => one.guest !== row.guest || !same(one.entry, row.entry));
    return kept ? [...others, row] : others;
}
