import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import { held, unfit } from '../../../../../kernel/record/record.ts';
import type { Book, Carry, Move, Shelf } from '../../../../../kernel/record/record.ts';
import type { Guest, Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import {
    running as guestRunning,
    taken as guestTaken,
    missing,
} from '../../../../hypervisor/contract/modes.ts';
import { noMachine, running, taken } from '../../../contract/modes.ts';
import { document, store, written } from './record.ts';
import type { Record } from './record.ts';
import { is, joined, withoutCancel } from './said.ts';

// value: what a rename reads of the host whose machine it renames: its records, the shelf they are kept on, and the
// carry of every other store whose keys or documents name a machine.
export type Renaming = {
    readonly book: Book<Record>;
    readonly carries: readonly Carry[];
    readonly shelf: Shelf;
};

// value: a guest of the hypervisor opened, by the old name and the new it is moved between.
export type Moving = { readonly from: string; readonly opened: Hypervisor; readonly to: string };

// invariant: a rename the hypervisor refuses is said in the words of this brick: a guest that runs, a name taken.
function refusal(moving: Moving, error: unknown): unknown {
    if (is(error, guestRunning)) {
        return running.of(moving.from);
    }
    if (is(error, guestTaken)) {
        return taken.because(moving.to, failure(error)?.unwrap());
    }
    if (is(error, missing)) {
        return noMachine.of(moving.from);
    }
    return error;
}

async function holds(context: Context, book: Book<Record>, name: string): Promise<boolean> {
    const [, found] = await book.get(context, name);
    return found;
}

// value: the record without the rename it said.
function unsaid(kept: Record): Record {
    const { renaming: _said, ...rest } = kept;
    return rest;
}

// value: the record's own part in a rekey: the record of the old name, under the new, saying no rename, judged by its
// document before it moves.
function moved(from: string, to: string): Move {
    return {
        row: (key, current) => {
            if (key !== from) {
                return [key, current, false];
            }
            const [kept] = document.parse(`${store.name}/${from}`, current);
            if (kept === undefined) {
                throw unfit.of(`${store.name}/${from}`);
            }
            const next = written({ ...unsaid(kept), name: to });
            const judged = document.parse(`${store.name}/${to}`, next)[2];
            if (judged.length > 0) {
                throw unfit.because(`${store.name}/${to}`, new Error(judged.error()));
            }
            return [to, next, true];
        },
        store: store.name,
    };
}

// invariant: a record that says a rename no rename of this engine is moving is put back whole under its own name: its
// guest, when it stands under the new name alone, is renamed back, then the record says no rename. A guest that stands
// under neither name is left as it is, and so is the record.
export async function putBack(
    context: Context,
    book: Book<Record>,
    guests: readonly Guest[],
    moving: Moving,
): Promise<void> {
    const there = (name: string): boolean => guests.some((guest) => guest.name === name);
    const { from, to } = moving;
    if (!there(from)) {
        if (!there(to) || (await holds(context, book, to))) {
            return;
        }
        await moving.opened.rename(context, to, from);
    }
    await book.amend(withoutCancel(context), from, (kept, found) => {
        if (!found || kept === undefined) {
            throw noMachine.of(from);
        }
        return written(unsaid(kept));
    });
}

// value: a rename that failed, put back whole under the old name, whatever the guest's name is now; what failed in
// putting it back, or nothing.
async function settled(context: Context, book: Book<Record>, moving: Moving): Promise<unknown> {
    const kept = withoutCancel(context);
    try {
        await putBack(kept, book, await moving.opened.guests(kept), moving);
        return undefined;
    } catch (error) {
        return error;
    }
}

// invariant: a machine is renamed only stopped, with its record, under a name no guest and no record holds. The record
// says the rename first, then the guest is renamed, then one step of the memory moves the record, its pin, its mounts
// and its image with it, under the new name, beside every store it carries; a step that fails puts the guest back
// under the old name, so the machine is whole under one name or the other, never split. An engine that ends between
// the two leaves the record saying the rename, and the next read puts the guest back under the old name.
export async function renamed(context: Context, host: Renaming, moving: Moving): Promise<void> {
    const { from, opened, to } = moving;
    const guests = await opened.guests(context);
    const at = guests.find((guest) => guest.name === from);
    if (at === undefined) {
        throw noMachine.of(from);
    }
    if (at.running) {
        throw running.of(from);
    }
    if (guests.some((guest) => guest.name === to) || (await holds(context, host.book, to))) {
        throw taken.of(to);
    }
    await host.book.amend(context, from, (kept, found) => {
        if (!found || kept === undefined) {
            throw noMachine.of(from);
        }
        return written({ ...kept, renaming: to });
    });
    try {
        await opened.rename(context, from, to);
    } catch (error) {
        throw joined(refusal(moving, error), await settled(context, host.book, moving));
    }
    try {
        await host.shelf.rekey(context, [
            moved(from, to),
            ...host.carries.map((carry) => carry(from, to)),
        ]);
    } catch (error) {
        const said = is(error, held) ? taken.because(to, error) : error;
        throw joined(said, await settled(context, host.book, moving));
    }
}
