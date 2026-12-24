import { randomBytes } from 'node:crypto';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Copies } from './gateway/copies.ts';

// value: how many copies that ended without a word a machine is asked to sweep, the last ones; what an older one left
// is said by its path, as any this engine knows nothing of.
const most = 100;

// value: how long the engine has to forget a copy that left nothing, whatever cancelled that copy.
const forgetting = 10_000;

// value: the name of what one side of a copy lays in a machine, the ids its scripts are handed: its own, the copies
// of this machine that ended and may have left something, the ones of the other machines; and what forgets it.
export type Marked = {
    readonly ended: readonly string[];
    readonly gone: (context: Context) => Promise<void>;
    readonly id: string;
    readonly others: readonly string[];
};

// value: copies kept nowhere but here, for the machines of an engine that has no memory of its own.
export function unkept(): Copies {
    const rows = new Map<string, string>();
    return {
        add: async (_context, machine, id) => {
            rows.set(id, machine);
            await Promise.resolve();
        },
        drop: async (_context, _machine, id) => {
            rows.delete(id);
            await Promise.resolve();
        },
        of: async (_context, machine) => {
            const all = [...rows];
            return await Promise.resolve({
                here: all.filter(([, at]) => at === machine).map(([id]) => id),
                others: all.filter(([, at]) => at !== machine).map(([id]) => id),
            });
        },
    };
}

// invariant: a copy is told apart by an id no other has, its first half this run of the engine's, written down before
// the copy lays anything, so what it leaves is known by the engine that laid it and never by what a machine says of
// itself. A copy at work in this engine is never told as ended; one it could not write down is not begun.
export class Marks {
    readonly #copies: Copies;
    readonly #run: string;
    readonly #working: Set<string>;

    constructor(copies: Copies) {
        this.#copies = copies;
        this.#run = randomBytes(6).toString('hex');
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
    ): Promise<T> {
        const id = `${this.#run}${randomBytes(6).toString('hex')}`;
        this.#working.add(id);
        try {
            const { here, others } = await this.#copies.of(context, machine);
            const ended = here.filter((one) => !this.#working.has(one));
            for (const old of ended.slice(0, -most)) {
                await this.#copies.drop(context, machine, old);
            }
            await this.#copies.add(context, machine, id);
            return await act({
                ended: ended.slice(-most),
                gone: async (asked) => {
                    await this.#gone(asked, machine, id);
                },
                id,
                others: others.filter((one) => !this.#working.has(one)).slice(-most),
            });
        } finally {
            this.#working.delete(id);
        }
    }

    // invariant: a copy that could not be forgotten stays written down as ended, which harms nothing: its id is no
    // other copy's.
    async #gone(context: Context, machine: string, id: string): Promise<void> {
        const bounded = { signal: AbortSignal.timeout(forgetting), values: context.values };
        await this.#copies.drop(bounded, machine, id).catch(() => undefined);
    }
}
