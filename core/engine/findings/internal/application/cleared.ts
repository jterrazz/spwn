import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Unnamed } from '../../../../kernel/record/forgotten.ts';
import { declare, kept, open as opened } from '../../../../kernel/record/record.ts';
import type { Book as Kept, Move, Shelf } from '../../../../kernel/record/record.ts';
import { clearanceDocument } from '../../contract/findings.ts';
import type { Need } from '../../contract/findings.ts';
import type { Identify } from './identity.ts';

type Clearance = {
    readonly check: string;
    readonly from: string;
    readonly machine: string;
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
            from: clearance.from,
            machine: clearance.machine,
            check: clearance.check,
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
// finds none of them cleared. A clear of another Mac's need, or one that cannot be read, is left.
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
                check: clearance.check,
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

// invariant: a machine of this Mac deleted loses every clear of a need this Mac read of it, so a machine made again
// under its id finds none of them cleared (FORGET-NAMED-DOCS). A clear of another machine, of another Mac's need, or
// one that cannot be read, is left.
export const unnamed: Unnamed = {
    row: (_key, document, id) => {
        const clearance = clearanceOf(document);
        return clearance?.from === thisMac && clearance.machine === id ? null : undefined;
    },
    store: clearedStore.name,
};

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
    async held(context: Context): Promise<ReadonlyMap<string, Clearance>> {
        try {
            const [entries] = await this.#book.list(context);
            return new Map(entries.map((entry) => [entry.key, entry.document]));
        } catch {
            return new Map();
        }
    }

    async mark(context: Context, needs: readonly Need[]): Promise<readonly Need[]> {
        const held = await this.held(context);
        return needs.map((need) => ({ ...need, cleared: clears(held, need) }));
    }

    async left(context: Context, needs: readonly Need[]): Promise<readonly Need[]> {
        const held = await this.held(context);
        return needs.filter((need) => !clears(held, need));
    }
}

// invariant: a clear hides the need it was made of alone: kept under its id, it names the same Mac, machine and check,
// and says the same words, so another need that shares its id, whoever steered it there, is never hidden by it.
function clears(held: ReadonlyMap<string, Clearance>, need: Need): boolean {
    const clearance = held.get(need.id);
    return (
        clearance !== undefined &&
        clearance.from === need.from &&
        clearance.machine === need.machine &&
        clearance.check === need.check &&
        clearance.says === need.says
    );
}
