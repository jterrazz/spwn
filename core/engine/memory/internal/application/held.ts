import type { Context } from '../../../../kernel/confirmation/context.ts';
import { keysOf } from '../../../../kernel/record/record.ts';
import type { Move, Row, Shelf } from '../../../../kernel/record/record.ts';
import { closed } from '../../contract/memory.ts';

// value: the shelf as the program holds it from its composition: none until the engine opens the memory in its
// folder, and every call refused as closed until then.
export class Held implements Shelf {
    #shelf: Shelf | undefined;

    hold(shelf: Shelf | undefined): void {
        this.#shelf = shelf;
    }

    async put(context: Context, store: string, key: string, document: Uint8Array): Promise<void> {
        await this.#held().put(context, store, key, document);
    }

    async get(
        context: Context,
        store: string,
        key: string,
    ): Promise<readonly [document: Uint8Array, found: boolean]> {
        return await this.#held().get(context, store, key);
    }

    async keys(context: Context, store: string): Promise<readonly string[]> {
        return await keysOf(this.#held(), context, store);
    }

    async list(context: Context, store: string): Promise<readonly Row[]> {
        return await this.#held().list(context, store);
    }

    async all(context: Context): Promise<readonly Row[]> {
        return await this.#held().all(context);
    }

    async delete(context: Context, store: string, key: string): Promise<void> {
        await this.#held().delete(context, store, key);
    }

    async amend(
        context: Context,
        store: string,
        key: string,
        change: (current: Uint8Array, found: boolean) => Uint8Array,
    ): Promise<void> {
        await this.#held().amend(context, store, key, change);
    }

    async rekey(context: Context, moves: readonly Move[]): Promise<void> {
        await this.#held().rekey(context, moves);
    }

    async empty(context: Context, ...stores: readonly string[]): Promise<void> {
        await this.#held().empty(context, ...stores);
    }

    #held(): Shelf {
        if (this.#shelf === undefined) {
            throw closed.of('');
        }
        return this.#shelf;
    }
}
