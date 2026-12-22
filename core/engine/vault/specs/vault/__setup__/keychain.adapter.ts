import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import { noKeychain } from '../../../contract/modes.ts';

// value: a keychain held in memory; it keeps each item of the program's service as the bytes it was handed, beside the
// items other programs keep there under their own services, by service then item. A proof may lock it, and then it
// keeps and opens nothing yet still lets an item go, as macOS does with a locked keychain; or make it refuse every
// act, as a keychain the program cannot reach does.
export class Keychain {
    locked = false;
    readonly others = new Map<string, Map<string, Uint8Array>>();
    refusing = false;
    readonly #items = new Map<string, Uint8Array>();

    async has(_context: Context, item: string): Promise<boolean> {
        if (this.locked || this.refusing) {
            throw noKeychain.of(item);
        }
        return await Promise.resolve(this.#items.has(item));
    }

    async forget(_context: Context): Promise<number> {
        if (this.refusing) {
            throw noKeychain.of('a keychain out of reach');
        }
        const forgotten = this.#items.size;
        this.#items.clear();
        return await Promise.resolve(forgotten);
    }

    async keep(_context: Context, item: string, value: Value): Promise<void> {
        if (this.locked || this.refusing) {
            throw noKeychain.of('a locked keychain');
        }
        this.#items.set(item, value.reveal() ?? new Uint8Array());
        await Promise.resolve();
    }

    async open(_context: Context, item: string): Promise<Value> {
        if (this.locked || this.refusing) {
            throw noKeychain.of('a locked keychain');
        }
        const plain = this.#items.get(item);
        if (plain === undefined) {
            throw noKeychain.of(item);
        }
        return await Promise.resolve(hold(item, plain));
    }

    async drop(_context: Context, item: string): Promise<void> {
        if (this.refusing) {
            throw noKeychain.of('a keychain out of reach');
        }
        this.#items.delete(item);
        await Promise.resolve();
    }

    // value: the items the keychain holds, by name, for a proof to read what was kept.
    items(): readonly string[] {
        return [...this.#items.keys()];
    }
}
