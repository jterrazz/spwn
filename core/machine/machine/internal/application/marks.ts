import { randomBytes } from 'node:crypto';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Copies } from './gateway/copies.ts';

// value: how many copies that ended without a word a machine is asked to sweep, the last ones; what an older one left
// is said by its path, as any this engine knows nothing of.
const most = 100;

// value: how long the engine has to forget a copy that left nothing, whatever cancelled that copy.
const forgetting = 10_000;

// value: the name of what one side of a copy lays in a machine, the ids its scripts are handed: its own, the copies
// of this machine that ended and may have left something, the ones of the other machines or no longer written down; and
// what forgets it, or another of them; and which of the ended to look for, by where each was to land, if it is known.
export type Marked = {
    readonly ended: readonly string[];
    readonly gone: (context: Context, id?: string) => Promise<void>;
    readonly id: string;
    readonly looked: ReadonlyMap<string, string | undefined>;
    readonly others: readonly string[];
};

// value: copies kept nowhere but here, for the machines of an engine that has no memory of its own.
export function unkept(): Copies {
    const rows = new Map<string, string>();
    const places = new Map<string, string>();
    return {
        add: async (_context, machine, id, at) => {
            rows.set(id, machine);
            if (at !== undefined) {
                places.set(id, at);
            }
            await Promise.resolve();
        },
        drop: async (_context, _machine, id) => {
            rows.delete(id);
            await Promise.resolve();
        },
        of: async (_context, machine) => {
            const all = [...rows];
            return await Promise.resolve({
                at: places,
                here: all.filter(([, at]) => at === machine).map(([id]) => id),
                others: all.filter(([, at]) => at !== machine).map(([id]) => id),
            });
        },
    };
}

// invariant: a copy is told apart by an id no other has, its first half this run of the engine's, written down before
// the copy lays anything, so what it leaves is known by the engine that laid it and never by what a machine says of
// itself. A copy at work in this engine is never told as ended; one it could not write down is not begun. One of this
// run that may have left something is held here too: a reset empties what is written down, and the next copies are then
// told it as one of the others, so what it keeps is still said by its path.
export class Marks {
    readonly #copies: Copies;
    readonly #left: Set<string>;
    readonly #run: string;
    readonly #sought: Set<string>;
    readonly #working: Set<string>;

    constructor(copies: Copies) {
        this.#copies = copies;
        this.#left = new Set();
        this.#run = randomBytes(6).toString('hex');
        this.#sought = new Set();
        this.#working = new Set();
    }

    // value: the copies of a machine that ended and may have left something there, for who only reads it.
    async ended(context: Context, machine: string): Promise<readonly string[]> {
        const { here } = await this.#copies.of(context, machine);
        return here.filter((id) => !this.#working.has(id)).slice(-most);
    }

    async marking<T>(
        context: Context,
        machine: string,
        act: (marked: Marked) => Promise<T>,
        to?: string,
    ): Promise<T> {
        const id = `${this.#run}${randomBytes(6).toString('hex')}`;
        this.#working.add(id);
        try {
            const { at, here, others } = await this.#copies.of(context, machine);
            const ended = here.filter((one) => !this.#working.has(one));
            for (const old of ended.slice(0, -most)) {
                await this.#copies.drop(context, machine, old);
            }
            const strays = [...this.#left].filter((one) => !here.includes(one));
            const unknown = [...new Set([...others, ...strays])];
            await this.#copies.add(context, machine, id, to);
            this.#keep(id);
            return await act({
                ended: ended.slice(-most),
                gone: async (asked, one = id) => {
                    await this.#gone(asked, machine, one);
                },
                id,
                looked: this.#looked(ended.slice(-most), at),
                others: unknown.filter((one) => !this.#working.has(one)).slice(-most),
            });
        } finally {
            this.#working.delete(id);
        }
    }

    // invariant: a copy written down with no place is looked for all over the home, which may be long, so once in a run of
    // the engine.
    #looked(
        ended: readonly string[],
        at: ReadonlyMap<string, string>,
    ): ReadonlyMap<string, string | undefined> {
        const looked = ended.filter((id) => at.has(id) || !this.#sought.has(id));
        for (const id of looked) {
            this.#sought.add(id);
        }
        return new Map(looked.map((id) => [id, at.get(id)]));
    }

    #keep(id: string): void {
        this.#left.add(id);
        for (const old of [...this.#left].slice(0, -most)) {
            this.#left.delete(old);
        }
    }

    // invariant: a copy that could not be forgotten stays written down as ended, which harms nothing: its id is no
    // other copy's.
    async #gone(context: Context, machine: string, id: string): Promise<void> {
        this.#left.delete(id);
        const bounded = { signal: AbortSignal.timeout(forgetting), values: context.values };
        await this.#copies.drop(bounded, machine, id).catch(() => undefined);
    }
}
