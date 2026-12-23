import type { Context } from '../confirmation/context.ts';
import { planned } from './planned.ts';
import type { Move, Row, Shelf } from './record.ts';

// value: two names in the order of their UTF-8 bytes, as Go's `strings.Compare` orders them.
function compared(a: string, b: string): number {
    return Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

// value: a shelf held in the memory of the process and lost with it, for the proofs of a brick that keeps a store;
// it passes the contract every shelf passes.
// invariant: each method runs whole before it answers, with no wait between its read and its write, so each is one
// step, as the Go's lock made it; a change or a move that asks the shelf again from inside its step is refused, as the
// Go's lock would have held it forever. Every document is copied as it comes in and as it goes out, so no caller holds
// the bytes the shelf keeps.
export class Process implements Shelf {
    readonly #rows = new Map<string, Map<string, Uint8Array>>();
    #busy = false;

    async put(_context: Context, store: string, key: string, document: Uint8Array): Promise<void> {
        this.#free();
        this.#put(store, key, document);
    }

    async get(
        _context: Context,
        store: string,
        key: string,
    ): Promise<readonly [document: Uint8Array, found: boolean]> {
        this.#free();
        const document = this.#rows.get(store)?.get(key);
        return document === undefined ? [new Uint8Array(), false] : [document.slice(), true];
    }

    async list(_context: Context, store: string): Promise<readonly Row[]> {
        this.#free();
        return this.#listed(store);
    }

    async all(_context: Context): Promise<readonly Row[]> {
        this.#free();
        return [...this.#rows.keys()].toSorted(compared).flatMap((store) => this.#listed(store));
    }

    async delete(_context: Context, store: string, key: string): Promise<void> {
        this.#free();
        this.#rows.get(store)?.delete(key);
    }

    async amend(
        _context: Context,
        store: string,
        key: string,
        change: (current: Uint8Array, found: boolean) => Uint8Array,
    ): Promise<void> {
        this.#free();
        const current = this.#rows.get(store)?.get(key);
        const next = this.#inside(() =>
            change(current?.slice() ?? new Uint8Array(), current !== undefined),
        );
        this.#put(store, key, next);
    }

    async empty(_context: Context, ...stores: readonly string[]): Promise<void> {
        this.#free();
        for (const store of stores) {
            this.#rows.delete(store);
        }
    }

    async rekey(_context: Context, moves: readonly Move[]): Promise<void> {
        this.#free();
        const [gone, written] = this.#inside(() => planned(moves, (store) => this.#listed(store)));
        for (const row of gone) {
            this.#rows.get(row.store)?.delete(row.key);
        }
        for (const row of written) {
            this.#put(row.store, row.key, row.document);
        }
    }

    // value: a row written as it is, judged by nothing, as a document another build wrote or a damaged one stands.
    plant(store: string, key: string, document: Uint8Array): void {
        this.#free();
        this.#put(store, key, document);
    }

    #free(): void {
        if (this.#busy) {
            throw new Error(
                'record: the shelf in memory is asked again from inside a change or a move',
            );
        }
    }

    #inside<T>(step: () => T): T {
        this.#busy = true;
        try {
            return step();
        } finally {
            this.#busy = false;
        }
    }

    #put(store: string, key: string, document: Uint8Array): void {
        const rows = this.#rows.get(store) ?? new Map<string, Uint8Array>();
        rows.set(key, document.slice());
        this.#rows.set(store, rows);
    }

    #listed(store: string): Row[] {
        return [...(this.#rows.get(store) ?? new Map<string, Uint8Array>())]
            .map(([key, document]) => ({ document: document.slice(), key, store }))
            .toSorted((a, b) => compared(a.key, b.key));
    }
}

export function inProcess(): Process {
    return new Process();
}
