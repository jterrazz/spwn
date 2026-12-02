import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { declare, kept, open as opened } from '../../../../kernel/record/record.ts';
import type { Book as Kept, Move, Shelf } from '../../../../kernel/record/record.ts';
import { clearanceDocument } from '../../contract/findings.ts';
import type { Need } from '../../contract/findings.ts';
import type { Identify } from './identity.ts';

type Clearance = {
    readonly check?: string;
    readonly from?: string;
    readonly machine?: string;
    readonly says: string;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the store of the clears, one row per need the owner cleared at this Mac, under its id. Only the owner can
// clear one again, so a reset never reaches it.
export const clearedStore = declare('findings.cleared', kept, clearanceDocument);

function clearedOf(clearance: Clearance): Uint8Array {
    return encoder.encode(
        JSON.stringify({
            kind: clearanceDocument.kind,
            says: clearance.says,
            ...(clearance.from === undefined || clearance.from === ''
                ? {}
                : { from: clearance.from }),
            ...(clearance.machine === undefined || clearance.machine === ''
                ? {}
                : { machine: clearance.machine }),
            ...(clearance.check === undefined || clearance.check === ''
                ? {}
                : { check: clearance.check }),
        }),
    );
}

function clearanceOf(document: Uint8Array): Clearance | undefined {
    try {
        const read: unknown = JSON.parse(decoder.decode(document));
        if (typeof read !== 'object' || read === null) {
            return undefined;
        }
        const text = (key: string): string => {
            const held: unknown = Object.entries(read).find(([name]) => name === key)?.[1];
            return typeof held === 'string' ? held : '';
        };
        return {
            check: text('check'),
            from: text('from'),
            machine: text('machine'),
            says: text('says'),
        };
    } catch {
        return undefined;
    }
}

// invariant: a machine of this Mac renamed takes every clear of a need this Mac read of it, each under the id the
// same need has under the new name, so a need cleared stays cleared, and a machine that takes the old name later
// finds none of them cleared. A clear of another Mac's need, or one kept before a clear named its machine, is left.
export function carriedBy(identify: Identify, from: string, to: string): Move {
    return {
        row: (key, document) => {
            const clearance = clearanceOf(document);
            if (
                clearance === undefined ||
                clearance.from !== thisMac ||
                clearance.machine !== from
            ) {
                return [key, document, false];
            }
            const need = identify({
                check: clearance.check ?? '',
                cleared: false,
                from: thisMac,
                machine: to,
                repair: '',
                says: clearance.says,
                tone: '',
                unread: false,
            });
            return [need.id, clearedOf({ ...clearance, machine: to }), true];
        },
        store: clearedStore.name,
    };
}

// value: the ids the owner cleared at this Mac, kept in the memory, so a clear outlives the engine.
export class Cleared {
    readonly #book: Kept<Clearance>;

    constructor(shelf: Shelf) {
        this.#book = opened(clearedStore, clearanceDocument, shelf);
    }

    async add(context: Context, need: Need): Promise<void> {
        await this.#book.put(
            context,
            need.id,
            clearedOf({
                check: need.check,
                from: need.from,
                machine: need.machine,
                says: need.says,
            }),
        );
    }

    // invariant: a clear that cannot be read hides nothing: a store that cannot be listed, and a row that no longer
    // fits, clear no need, so every need stays listed.
    async ids(context: Context): Promise<readonly string[]> {
        try {
            const [entries] = await this.#book.list(context);
            return entries.map((entry) => entry.key);
        } catch {
            return [];
        }
    }

    async mark(context: Context, needs: readonly Need[]): Promise<readonly Need[]> {
        const ids = await this.ids(context);
        return needs.map((need) => ({ ...need, cleared: ids.includes(need.id) }));
    }

    async left(context: Context, needs: readonly Need[]): Promise<readonly Need[]> {
        const ids = await this.ids(context);
        return needs.filter((need) => !ids.includes(need.id));
    }
}
