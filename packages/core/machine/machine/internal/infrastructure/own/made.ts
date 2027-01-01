import { thisMac } from '../../../../../extension/machine.ts';
import { calledBy } from '../../../../../kernel/call/caller.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { changed } from '../../../../../kernel/confirmation/known.ts';
import { thisMacCreation } from '../../../../../kernel/record/forgotten.ts';
import { open } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../../kernel/record/record.ts';
import { noMachine } from '../../../contract/modes.ts';
import { guestNamed } from '../../domain/name.ts';
import { creationIn, document, store } from './record.ts';
import type { Record } from './record.ts';

// invariant: the creation of a machine the engine made, by its name or its id: its id, an `@`, then the digits of when
// its record was written, which a machine made again under the same name never shares and a rename keeps. This Mac,
// which no record makes, is `this-mac`, with no `@`; a word no record holds is no machine.
export function creationOf(shelf: Shelf): (context: Context, machine: string) => Promise<string> {
    const find = madeBy(shelf);
    return async (context, machine) => {
        if (machine === thisMac) {
            return thisMacCreation;
        }
        const found = await find(context, machine);
        if (found === undefined) {
            throw noMachine.of(machine);
        }
        return found.creation;
    };
}

// value: a machine as the memory knows it: its creation, the identity of the disk it was made with, empty when its
// record kept none, its id and its name,
// and the creation of the machine that made it, empty when its owner did.
type Made = {
    readonly by: string;
    readonly creation: string;
    readonly disk: string;
    readonly id: string;
    readonly name: string;
};

// value: the machine of a name or an id, none when no record that can be read holds it.
export function madeBy(
    shelf: Shelf,
): (context: Context, machine: string) => Promise<Made | undefined> {
    const book = open(store, document, shelf);
    return async (context, machine) => {
        const [rows] = await book.list(context);
        const found = guestNamed(
            rows.map((row) => row.document),
            machine,
        );
        return (
            found && {
                by: found.by ?? '',
                creation: creationIn(found),
                disk: found.guest ?? '',
                id: found.id,
                name: found.name,
            }
        );
    };
}

// invariant: who asks a create is written with its claim, by its creation and the name it has at that moment, for good:
// a maker deleted since it asked makes nothing.
export async function askedBy(
    context: Context,
    book: Pick<Book<Record>, 'get'>,
): Promise<Pick<Record, 'by' | 'by_name'>> {
    const caller = calledBy(context);
    if (caller === undefined) {
        return {};
    }
    const [maker] = await book.get(context, caller.id);
    if (maker === undefined || creationIn(maker) !== caller.creation) {
        throw noMachine.of(caller.id);
    }
    return { by: caller.creation, by_name: maker.name };
}

// value: the creations the records hold now.
export function creationsOf(records: readonly { readonly document: Record }[]): Set<string> {
    return new Set(records.map(({ document: one }) => creationIn(one)));
}

// value: who made a machine, as its record says it, beside the creations that are there; nothing for the owner's.
export function makerOf({ by = '', by_name: name = '' }: Record, there: ReadonlySet<string>) {
    if (by === '') {
        return {};
    }
    const id = by.slice(0, by.lastIndexOf('@'));
    const gone = there.has(by) ? {} : { gone: true };
    return { maker: { creation: by, id, name: name === '' ? id : name, ...gone } };
}

// invariant: what a machine deletes is held once more against the record as it goes: the machine it made, by its
// creation, so one made since under the same id is never the one that goes.
export async function itsOwn(
    context: Context,
    book: Pick<Book<Record>, 'get'>,
    { id, name }: Pick<Record, 'id' | 'name'>,
): Promise<void> {
    const caller = calledBy(context);
    const [kept] = caller === undefined ? [] : await book.get(context, id);
    if (caller !== undefined && kept?.by !== caller.creation) {
        throw changed.of(name);
    }
}
