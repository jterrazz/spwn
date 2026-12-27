import { program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failureIn } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Book as Stored } from '../../../../kernel/record/record.ts';
import { hold } from '../../../../kernel/secret/value.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import {
    appeared,
    duplicate,
    keychainLocked,
    keychainUntrusted,
    noKeychain,
    unknown,
} from '../../contract/modes.ts';
import { remove } from '../../contract/vault.ts';
import type { BookDocument, Removed } from '../../contract/vault.ts';
import { Book, held, item, validName } from '../domain/book.ts';
import { noted } from './bounds.ts';
import { different, StatusError, taken, unread } from './gateway/gateway.ts';
import type { Added, Keychain } from './gateway/gateway.ts';
import { bookKey, rowOf, written } from './store.ts';

const mark = 'removing.';

function removing(name: string): string {
    return `${mark}${name}`;
}

function incomplete(name: string): FailureError {
    return unknown.of(
        name,
        `\`${program} vault remove ${name} --yes\` to finish its removal, then add it again`,
    );
}

function isLock(error: unknown): boolean {
    return failureIn(error)?.mode === keychainLocked;
}

// invariant: a lock is said as one only where the keychain changed nothing, and an item kept by another build by its own
// name. Any other refusal may be incomplete, and says the number macOS answered and nothing else of the keychain.
function refusal(error: unknown, name: string, finishing?: string): FailureError {
    if (isLock(error) && finishing === undefined) {
        return keychainLocked.of(name);
    }
    if (failureIn(error)?.mode === keychainUntrusted) {
        return keychainUntrusted.of(item(name));
    }
    const number = error instanceof StatusError ? `: the keychain answered ${error.status}` : '';
    return noKeychain.of(`${name}${number}`, finishing);
}

export class Items {
    readonly #book: Stored<BookDocument>;
    readonly #keys: Keychain;
    // value: the removals under way in this process, which nothing cut.
    readonly #going = new Set<string>();

    constructor(book: Stored<BookDocument>, keys: Keychain) {
        this.#book = book;
        this.#keys = keys;
    }

    async #pending(context: Context, name: string): Promise<boolean> {
        const [, found] = await this.#book.get(context, removing(name));
        return found;
    }

    // value: the names whose removal was cut short, by the marks left, without the ones under way.
    async unfinished(context: Context): Promise<readonly string[]> {
        const keys = await this.#book.keys(context);
        return keys
            .filter((key) => key.startsWith(mark))
            .map((key) => key.slice(mark.length))
            .filter((name) => !this.#going.has(name));
    }

    async #present(context: Context, name: string): Promise<boolean | undefined> {
        try {
            return await this.#keys.has?.(context, item(name));
        } catch (error) {
            throw refusal(error, name);
        }
    }

    // invariant: a removal asks a locked keychain for nothing and leaves no mark of itself; past any other refusal it goes
    // on, since the item may still be deleted.
    async #unlocked(context: Context, name: string): Promise<void> {
        try {
            await this.#present(context, name);
        } catch (error) {
            if (isLock(error)) {
                throw error;
            }
        }
    }

    async vacant(context: Context, name: string): Promise<void> {
        if ((await this.#pending(context, name)) || (await this.#present(context, name)) === true) {
            throw duplicate.of(name);
        }
    }

    // invariant: the value is kept only where nothing stood under its name, and said kept only once the keychain was read
    // back and held it whole; the vault's own copy is overwritten then, whatever the keychain answered.
    async keep(context: Context, name: string, value: Value): Promise<void> {
        let told: Added;
        try {
            told = await this.#keys.add(context, item(name), value);
        } catch (error) {
            throw refusal(error, name);
        } finally {
            value.wipe();
        }
        if (told === taken) {
            throw appeared.of(name);
        }
        if (told === different || told === unread) {
            throw noKeychain.of(
                told === different
                    ? `${name}: the keychain did not give back what was typed`
                    : `${name}: the keychain took the value and could not be read back, so the item ${item(name)} is left in it and no listing names it`,
                `\`${program} vault remove ${name} --yes\`, then add it again`,
            );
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
        let read: Value;
        try {
            read = await this.#keys.open(context, item(name));
        } catch (error) {
            throw refusal(error, name);
        }
        const plain = read.reveal() ?? new Uint8Array();
        read.wipe();
        if (plain.length === 0) {
            throw noKeychain.of(name);
        }
        const value = hold(held(name), plain);
        plain.fill(0);
        return value;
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

    // invariant: the copies the machines hold go once the mark stands and while the book still names them, so a removal cut
    // half way takes them back when it is asked again.
    // invariant: once deletion can have reached the item, a crash must not revive its grants.
    // invariant: only a confirmed removal of the same name can clear this marker.
    async remove(
        context: Context,
        book: Book,
        name: string,
        takeBack: () => Promise<readonly string[]>,
    ): Promise<Removed> {
        const result = await this.removal(context, book, name);
        let left: readonly string[] = [];
        noted(context, remove.name, name);
        await this.#unlocked(context, name);
        this.#going.add(name);
        try {
            await this.#book.put(context, removing(name), written(new Book()));
            left = await takeBack();
            await this.#keys.drop(context, item(name));
            if (book.holds(name)) {
                const [next] = book.remove(name);
                await this.#book.put(context, bookKey, written(next));
            }
            await this.#book.delete(context, removing(name));
        } catch (error) {
            const finishing = `\`${program} vault remove ${name} --yes\` again to finish its removal`;
            throw refusal(error, name, finishing);
        } finally {
            this.#going.delete(name);
        }
        return left.length === 0 ? result : { ...result, left };
    }
}
