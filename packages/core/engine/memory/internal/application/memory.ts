import type { Plan } from '../../../../kernel/call/meta.ts';
import { program, keychain as service } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { refillable } from '../../../../kernel/record/record.ts';
import type { Shelf, Store } from '../../../../kernel/record/record.ts';
import {
    closed,
    fresher,
    halfFresh,
    keychainKept,
    noRecord,
    noStore,
    readable,
    twoResets,
    unsettled,
} from '../../contract/memory.ts';
import type { Dump, Reset, Resets } from '../../contract/memory.ts';
import { asideStore, asideWords, moved, readBy, unread } from './aside.ts';
import type { Kept, Lasting, Unread } from './aside.ts';
import { text } from './letters.ts';

function byBytes(one: string, other: string): number {
    return Buffer.compare(Buffer.from(one), Buffer.from(other));
}

// value: what is lost with a record of a store that says nothing closer.
const unknownOutside =
    'what it says Spwn set outside its memory is no longer known: look there and take it back by hand';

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
        const known = [asideStore, ...this.stores.map((store) => store.name)];
        if (input.store !== '' && !known.includes(input.store)) {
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

    // value: the stores an ordinary reset empties, by their names in order.
    #refilled(): readonly string[] {
        return this.stores
            .filter(
                (store) =>
                    store.keeping === refillable &&
                    !this.#lasting.some((one) => one.store === store.name),
            )
            .map((store) => store.name)
            .toSorted(byBytes);
    }

    // invariant: a reset empties, in one step, every store declared as filled again by the program, and reaches no
    // store that is kept, none that holds the last word on something that stands, and no row of a store the program
    // does not declare.
    async reset(context: Context, input: Resets): Promise<Reset> {
        if (input.record !== '') {
            const { lasting, row } = await this.#unread(context, input);
            if (!(await moved(context, this.shelf, lasting.store, row))) {
                throw noRecord.of(input.record);
            }
            return { emptied: [input.record] };
        }
        if (fresher(input.fresh)) {
            return await this.#fresh(context);
        }
        const emptied = this.#refilled();
        await this.shelf.empty(context, ...emptied);
        return { emptied };
    }

    // invariant: the plan of a reset is refused where the reset would be, before any word is asked, and names every
    // store that holds a row it would empty, how many, and what that store keeps, in its own words.
    async plan(context: Context, input: Resets): Promise<Plan> {
        if (input.record !== '') {
            const { lasting } = await this.#unread(context, input);
            return {
                steps: [
                    `set ${input.record} alone aside, which cannot be read: ${this.#says(lasting.store)}`,
                    lasting.loses ?? unknownOutside,
                    `keep it as it is in ${asideStore}, where nothing reads it again: \`${program} memory dump --store ${asideStore}\` prints it`,
                ],
                writes: ['memory.db'],
            };
        }
        const fresh = fresher(input.fresh);
        if (fresh) {
            await this.#settled(context);
        }
        const refilled = this.#refilled();
        const counts = new Map<string, number>();
        for (const { store } of await this.shelf.all(context)) {
            if (fresh || refilled.includes(store)) {
                counts.set(store, (counts.get(store) ?? 0) + 1);
            }
        }
        const emptied = [...counts]
            .toSorted(([a], [b]) => byBytes(a, b))
            .map(([store, rows]) => `empty ${store} (${String(rows)}): ${this.#says(store)}`);
        const keys =
            fresh && this.#forget !== undefined
                ? [`take the items Spwn keeps in the keychain under ${service}`]
                : [];
        const steps = [...keys, ...emptied];
        return steps.length === 0
            ? { steps: ['nothing is remembered: nothing would change'], writes: [] }
            : { steps, writes: ['memory.db'] };
    }

    // value: every record the memory holds that cannot be read, by its name, in the memory's order.
    async damaged(context: Context): Promise<readonly Unread[]> {
        return unread(await this.shelf.all(context), this.stores, this.#lasting);
    }

    #says(store: string): string {
        if (store === asideStore) {
            return asideWords;
        }
        const found = this.stores.find((one) => one.name === store);
        return found?.document.describe().says ?? 'rows no part of this build reads';
    }

    // invariant: one record is set aside alone only in a store whose rows stand alone, and only when it cannot be read:
    // one that can still says how to take back what it stands for.
    async #unread(
        context: Context,
        input: Resets,
    ): Promise<{ readonly lasting: Lasting; readonly row: Kept }> {
        if (fresher(input.fresh)) {
            throw twoResets.of(input.record);
        }
        const cut = input.record.indexOf('/');
        const [name, key] = [input.record.slice(0, Math.max(0, cut)), input.record.slice(cut + 1)];
        const lasting = this.#lasting.find((one) => one.store === name);
        const store = this.stores.find((one) => one.name === name);
        const [document, found] =
            lasting === undefined ? [undefined, false] : await this.shelf.get(context, name, key);
        if (lasting === undefined || document === undefined || !found) {
            throw noRecord.of(input.record);
        }
        const instead = lasting.instead?.(key);
        if (instead !== undefined) {
            throw noRecord.of(input.record, instead);
        }
        if (readBy(store, lasting, { document, key })) {
            const owed = lasting.owes?.({ document, key });
            throw readable.of(owed === undefined ? input.record : `${input.record}: ${owed}`);
        }
        return { lasting, row: { document, key } };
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
