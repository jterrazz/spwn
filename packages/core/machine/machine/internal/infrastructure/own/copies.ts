import { declare, open, refillable } from '../../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../../kernel/record/record.ts';
import {
    Document,
    label,
    nonEmpty,
    object,
    optional,
    required,
    string,
} from '../../../../../kernel/schema/schema.ts';
import type { Copies } from '../../application/gateway/copies.ts';
import { creationOf } from './made.ts';
import { store } from './record.ts';

const moment = string(nonEmpty());

const root = object('a copy at work', 'One copy that may have left something in a machine.', {
    at: optional(string(), 'the path it was to land at, empty for one read', label),
    began: required(moment, 'when it began, in UTC', label),
});

const document = new Document({
    address: 'packages/core/machine/machine/README.md',
    kind: 'machine-copy',
    root,
});

function creationIn(key: string): string {
    return key.slice(0, Math.max(0, key.indexOf('/')));
}

// value: the store of the copies that may have left something in a machine, each by the creation of the machine, then
// the id of the copy. A reset empties it: what a copy left is then said by its path, by the run of the engine that
// laid it too, and no longer swept.
export const copies = declare('machine.copies', refillable, document, creationIn);

// value: what the engine keeps of the machines it makes: the record of each, and the copies at work in them.
export const stores = [store, copies];

// value: the copies as the engine's own memory keeps them.
export function copiesOn(shelf: Shelf, clock: () => Date): Copies {
    const book = open(copies, document, shelf);
    const creation = creationOf(shelf);
    const at = async (...[context, machine, id]: Parameters<Copies['add']>): Promise<string> =>
        `${await creation(context, machine)}/${id}`;
    return {
        add: async (context, machine, id, path) => {
            const place = path === undefined ? {} : { at: path };
            const row = { kind: document.kind, ...place, began: clock().toISOString() };
            const key = await at(context, machine, id);
            const written = JSON.stringify(row);
            await book.put(context, key, new TextEncoder().encode(written));
        },
        drop: async (context, machine, id) => {
            await book.delete(context, await at(context, machine, id));
        },
        of: async (context, machine) => {
            const mine = await creation(context, machine);
            const [rows] = await book.list(context);
            const ids = (here: boolean): readonly string[] =>
                rows
                    .filter(({ key }) => (creationIn(key) === mine) === here)
                    .toSorted((one, other) =>
                        one.document.began.localeCompare(other.document.began),
                    )
                    .map(({ key }) => key.slice(key.indexOf('/') + 1));
            const places = rows.flatMap(({ document: { at: path }, key }) =>
                path === undefined ? [] : [[key.slice(key.indexOf('/') + 1), path] as const],
            );
            return { at: new Map(places), here: ids(true), others: ids(false) };
        },
    };
}
