import { keychain as service } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { refillable } from '../../../../kernel/record/record.ts';
import type { Shelf, Store } from '../../../../kernel/record/record.ts';
import {
    closed,
    fresher,
    halfFresh,
    keychainKept,
    noStore,
    unsettled,
} from '../../contract/memory.ts';
import type { Dump, Reset } from '../../contract/memory.ts';

const valid = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

const replacement = String.fromCodePoint(0xff_fd);

// value: each byte that begins a letter of more than one byte, by its range: how many bytes the letter takes, and
// the range its second byte must fall in, as Go's `utf8.DecodeRune` reads it: no surrogate, nothing past U+10FFFF, no
// form longer than it needs. Every byte after the second falls in 0x80 to 0xBF.
type Lead = {
    readonly from: number;
    readonly high: number;
    readonly low: number;
    readonly taken: number;
    readonly to: number;
};

const leads: readonly Lead[] = [
    { from: 0x80, high: 0xdf, low: 0xc2, taken: 2, to: 0xbf },
    { from: 0xa0, high: 0xe0, low: 0xe0, taken: 3, to: 0xbf },
    { from: 0x80, high: 0xec, low: 0xe1, taken: 3, to: 0xbf },
    { from: 0x80, high: 0xed, low: 0xed, taken: 3, to: 0x9f },
    { from: 0x80, high: 0xef, low: 0xee, taken: 3, to: 0xbf },
    { from: 0x90, high: 0xf0, low: 0xf0, taken: 4, to: 0xbf },
    { from: 0x80, high: 0xf3, low: 0xf1, taken: 4, to: 0xbf },
    { from: 0x80, high: 0xf4, low: 0xf4, taken: 4, to: 0x8f },
];

function within(byte: number | undefined, low: number, high: number): boolean {
    return byte !== undefined && byte >= low && byte <= high;
}

// value: how many bytes the letter of UTF-8 at a place takes, or none when the bytes there begin no letter.
function width(bytes: Uint8Array, at: number): number {
    const first = bytes[at] ?? 0;
    if (first < 0x80) {
        return 1;
    }
    const lead = leads.find((one) => first >= one.low && first <= one.high);
    if (lead === undefined) {
        return 0;
    }
    const { from, taken, to } = lead;
    const rest = Array.from({ length: taken - 2 }, (_, i) => bytes[at + 2 + i]);
    return within(bytes[at + 1], from, to) && rest.every((one) => within(one, 0x80, 0xbf))
        ? taken
        : 0;
}

// invariant: a document is printed as the oracle prints it, Go's bytes held as a text and written as JSON: each
// letter of UTF-8 as it is, and each byte that begins none as U+FFFD alone, where a decoder of the web would replace a
// whole broken sequence once.
export function text(bytes: Uint8Array): string {
    try {
        return valid.decode(bytes);
    } catch {
        let said = '';
        for (let at = 0; at < bytes.length;) {
            const taken = width(bytes, at);
            said += taken === 0 ? replacement : valid.decode(bytes.subarray(at, at + taken));
            at += Math.max(taken, 1);
        }
        return said;
    }
}

function byBytes(one: string, other: string): number {
    return Buffer.compare(Buffer.from(one), Buffer.from(other));
}

// value: a store that holds the last word on something that stands, by its name, and what one of its rows says is still
// to be taken back outside the memory: nothing when it owes nothing, or when the store never does.
export type Lasting = {
    readonly owes?:
        | ((row: { readonly document: Uint8Array; readonly key: string }) => string | undefined)
        | undefined;
    readonly store: string;
};

// value: the memory as its calls answer it: the stores the program declared, and the shelf once the engine opened it.
export class Memory {
    readonly stores: readonly Store[];
    readonly shelf: Shelf;
    readonly #forget: ((context: Context) => Promise<number>) | undefined;
    readonly #lasting: readonly Lasting[];

    constructor(
        stores: readonly Store[],
        shelf: Shelf,
        forget?: (context: Context) => Promise<number>,
        lasting: readonly Lasting[] = [],
    ) {
        this.stores = stores;
        this.shelf = shelf;
        this.#forget = forget;
        this.#lasting = lasting;
    }

    // invariant: the dump prints every row the memory holds, whichever brick declared its store, sorted by store then
    // key, each document as it was judged when it was written: what is printed is what is kept, and nothing else of the
    // program.
    async dump(context: Context, input: { readonly store: string }): Promise<Dump> {
        if (input.store !== '' && !this.stores.some((store) => store.name === input.store)) {
            throw noStore.of(input.store);
        }
        const rows =
            input.store === ''
                ? await this.shelf.all(context)
                : await this.shelf.list(context, input.store);
        return {
            rows: rows.map((row) => ({
                store: row.store,
                key: row.key,
                document: text(row.document),
            })),
        };
    }

    // invariant: a reset empties, in one step, every store declared as filled again by the program, and reaches no
    // store that is kept, none that holds the last word on something that stands, and no row of a store the program
    // does not declare.
    async reset(context: Context, input: { readonly fresh: string }): Promise<Reset> {
        if (fresher(input.fresh)) {
            return await this.#fresh(context);
        }
        const emptied = this.stores
            .filter(
                (store) =>
                    store.keeping === refillable &&
                    !this.#lasting.some((one) => one.store === store.name),
            )
            .map((store) => store.name)
            .toSorted(byBytes);
        await this.shelf.empty(context, ...emptied);
        return { emptied };
    }

    // invariant: a fresh start is refused, before the keychain is asked anything, while a record says something is
    // still to be taken back outside the memory: once the record is gone, nothing knows how to.
    async #settled(context: Context): Promise<void> {
        const owed: string[] = [];
        for (const { owes, store } of this.#lasting) {
            if (owes !== undefined) {
                const rows = await this.shelf.list(context, store);
                owed.push(...rows.flatMap((row) => owes(row) ?? []));
            }
        }
        if (owed.length > 0) {
            throw unsettled.of(owed.join('; '));
        }
    }

    // invariant: a fresh start takes the program's items from the keychain first, through the vault's forgetting it is
    // handed, then empties every store the memory holds, declared or not, in one step; a keychain that cannot be reached
    // or refuses empties nothing. Each step is whole and a run again does what it finds left, so a run killed between
    // the two is finished by the next. Nothing else is reached: no file, and no disk of a machine.
    async #fresh(context: Context): Promise<Reset> {
        await this.#settled(context);
        let forgotten = 0;
        if (this.#forget !== undefined) {
            try {
                forgotten = await this.#forget(context);
            } catch (error) {
                throw keychainKept.because(service, error);
            }
        }
        try {
            const emptied = await this.#emptied(context);
            return { emptied: forgotten > 0 ? [...emptied, `keychain: ${service}`] : emptied };
        } catch (error) {
            throw forgotten > 0 ? halfFresh.because(service, error) : error;
        }
    }

    async #emptied(context: Context): Promise<readonly string[]> {
        const held = await this.shelf.all(context);
        const emptied = [
            ...new Set([
                ...this.stores.map((store) => store.name),
                ...held.map((row) => row.store),
            ]),
        ].toSorted(byBytes);
        await this.shelf.empty(context, ...emptied);
        return emptied;
    }
}

async function refused(): Promise<never> {
    return await Promise.reject(closed.of(''));
}

// value: the memory read with no engine where none was ever made: it holds no row, and takes no write.
export const nothing: Shelf = {
    all: async () => await Promise.resolve([]),
    amend: refused,
    delete: refused,
    empty: refused,
    get: async () => await Promise.resolve([new Uint8Array(), false] as const),
    list: async () => await Promise.resolve([]),
    put: refused,
    rekey: refused,
};
