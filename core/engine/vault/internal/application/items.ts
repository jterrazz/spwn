import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Book as Stored } from '../../../../kernel/record/record.ts';
import { hold } from '../../../../kernel/secret/value.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import { duplicate, noKeychain, unknown } from '../../contract/modes.ts';
import type { BookDocument, Removed } from '../../contract/vault.ts';
import { Book, held, item, validName } from '../domain/book.ts';
import type { Keychain } from './gateway/gateway.ts';
import { bookKey, rowOf, written } from './store.ts';

function removing(name: string): string {
    return `removing.${name}`;
}

function incomplete(name: string): FailureError {
    return unknown.of(
        name,
        `run \`spwn vault remove ${name} --yes\` to finish its removal, then add it again`,
    );
}

export class Items {
    readonly #book: Stored<BookDocument>;
    readonly #keys: Keychain;

    constructor(book: Stored<BookDocument>, keys: Keychain) {
        this.#book = book;
        this.#keys = keys;
    }

    async #pending(context: Context, name: string): Promise<boolean> {
        const [, found] = await this.#book.get(context, removing(name));
        return found;
    }

    async #present(context: Context, name: string): Promise<boolean | undefined> {
        try {
            return await this.#keys.has?.(context, item(name));
        } catch {
            throw noKeychain.of(name);
        }
    }

    async vacant(context: Context, name: string): Promise<void> {
        if ((await this.#pending(context, name)) || (await this.#present(context, name)) === true) {
            throw duplicate.of(name);
        }
    }

    // invariant: a secret whose value is gone, or whose removal was cut, is granted to no machine.
    async grantable(context: Context, name: string): Promise<void> {
        if (
            (await this.#pending(context, name)) ||
            (await this.#present(context, name)) === false
        ) {
            throw incomplete(name);
        }
    }

    async open(context: Context, name: string): Promise<Value> {
        if (await this.#pending(context, name)) {
            throw incomplete(name);
        }
        try {
            const value = await this.#keys.open(context, item(name));
            if (!value.empty()) {
                return hold(held(name), value.reveal());
            }
        } catch {
            throw noKeychain.of(name);
        }
        throw noKeychain.of(name);
    }

    async removal(context: Context, book: Book, name: string): Promise<Removed> {
        const entry = book.find(name);
        if (entry !== undefined) {
            return { name, ended: rowOf(entry).granted };
        }
        if (
            validName(name) &&
            ((await this.#pending(context, name)) || (await this.#present(context, name)) === true)
        ) {
            return { name, ended: [] };
        }
        throw unknown.of(name);
    }

    // invariant: once deletion can have reached the item, a crash must not revive its grants.
    // invariant: only a confirmed removal of the same name can clear this marker.
    async remove(context: Context, book: Book, name: string): Promise<Removed> {
        const result = await this.removal(context, book, name);
        try {
            await this.#book.put(context, removing(name), written(new Book()));
            await this.#keys.drop(context, item(name));
            if (book.holds(name)) {
                const [next] = book.remove(name);
                await this.#book.put(context, bookKey, written(next));
            }
            await this.#book.delete(context, removing(name));
        } catch {
            throw noKeychain.of(name, 'retry removal of this name to finish cleanup');
        }
        return result;
    }
}
