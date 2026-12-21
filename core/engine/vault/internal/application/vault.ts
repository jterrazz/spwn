import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unnamedIn } from '../../../../kernel/record/forgotten.ts';
import type { Shelf, Book as Stored } from '../../../../kernel/record/record.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import { presentedBy } from '../../../device/contract/presented.ts';
import {
    blank,
    duplicate,
    far,
    noKeychain,
    noPresence,
    notGranted,
    unknown,
} from '../../contract/modes.ts';
import type {
    AddInput,
    BookDocument,
    Entry,
    Granted,
    GrantInput,
    Listing,
    Removed,
    RemoveInput,
    Revoked,
    RevokeInput,
    Row,
} from '../../contract/vault.ts';
import { Book, fromDocument, item, kind, named } from '../domain/book.ts';
import { approve, checked, consume, local, proposed, recipient } from './access.ts';
import type { Access, Start } from './access.ts';
import { unnamed } from './carried.ts';
import { entered, supportedInput } from './entry.ts';
import type { Clock, Field, Keychain, Presence, SignIns } from './gateway/gateway.ts';
import { Items } from './items.ts';
import { bookKey, rfc3339, rowOf, written } from './store.ts';

// value: what the vault is handed: its book, its clock, the doors to this Mac, and the names of the machines of this
// Mac, the one fleet a secret of this Mac may reach.
export type Given = {
    readonly access?: Access | undefined;
    readonly denied?: ((context: Context, machine: string) => Promise<boolean>) | undefined;
    readonly book: Stored<BookDocument>;
    readonly clock: Clock;
    readonly field: Field;
    readonly keychain: Keychain;
    readonly machines: ((context: Context) => Promise<readonly string[]>) | undefined;
    readonly presence: Presence;
    readonly shelf: Shelf;
    readonly signIns: SignIns;
};

export class Vault {
    readonly #given: Given;
    readonly #items: Items;
    // invariant: one change of the vault at a time: a value is kept, the book read and written, with none between.
    #changing: Promise<void> = Promise.resolve();

    constructor(given: Given) {
        this.#given = given;
        this.#items = new Items(given.book, given.keychain);
    }

    async #alone<T>(step: () => Promise<T>): Promise<T> {
        const before = this.#changing;
        const { promise, resolve } = Promise.withResolvers<undefined>();
        this.#changing = promise;
        await before;
        try {
            return await step();
        } finally {
            resolve(undefined);
        }
    }

    async #read(context: Context): Promise<Book> {
        const [document, found] = await this.#given.book.get(context, bookKey);
        return found && document !== undefined ? fromDocument(document) : new Book();
    }

    async #write(context: Context, book: Book): Promise<void> {
        await this.#given.book.put(context, bookKey, written(book));
    }

    async list(context: Context): Promise<Listing> {
        const book = await this.#read(context);
        return { secrets: book.secrets.map(rowOf) };
    }

    async #adding(context: Context, input: AddInput): Promise<string> {
        named(input.name);
        const chosen = kind(input.kind);
        const book = await this.#read(context);
        if (book.holds(input.name)) {
            throw duplicate.of(input.name);
        }
        supportedInput(this.#given, context, input);
        await this.#items.vacant(context, input.name);
        return chosen;
    }

    async addPlan(context: Context, input: AddInput): Promise<Plan> {
        await this.#adding(context, input);
        const asked =
            input['from-sign-in'] === ''
                ? `ask for the value of ${input.name} in a field this Mac shows`
                : `read this Mac's own sign-in to ${input['from-sign-in']}`;
        return {
            steps: [
                asked,
                "keep it in this Mac's keychain",
                `write ${input.name} in the book of the vault`,
            ],
            writes: [],
        };
    }

    // invariant: a value is never an input of the call: it is typed at this Mac in the field it shows, or read from this
    // Mac's own sign-in, then kept in the keychain before the book names it, so the book never names a secret it does not
    // hold.
    async add(context: Context, input: AddInput): Promise<Row> {
        return await this.#alone(async () => {
            const chosen = await this.#adding(context, input);
            const value = await entered(this.#given, context, input);
            if (value.empty()) {
                throw blank.of(input.name);
            }
            try {
                await this.#given.keychain.keep(context, item(input.name), value);
            } catch {
                throw noKeychain.of(input.name);
            }
            const book = await this.#read(context);
            const entry: Entry = {
                name: input.name,
                kind: chosen,
                added: rfc3339(this.#given.clock.now()),
                granted: [],
            };
            const next = book.keep(entry);
            try {
                await this.#write(context, next);
            } catch {
                throw noKeychain.of(
                    input.name,
                    'check the listing before retrying or removing this name',
                );
            }
            return rowOf(next.find(input.name) ?? entry);
        });
    }

    async removePlan(context: Context, input: RemoveInput): Promise<Plan> {
        const book = await this.#read(context);
        const entry = await this.#items.removal(context, book, input.secret);
        return {
            steps: [
                `remove the value of ${input.secret} from this Mac's keychain`,
                ...entry.ended.map((machine) => `end the use of ${input.secret} by ${machine}`),
                `remove ${input.secret} from the book of the vault`,
            ],
            writes: [],
        };
    }

    async remove(context: Context, input: RemoveInput): Promise<Removed> {
        return await this.#alone(async () => {
            const book = await this.#read(context);
            return await this.#items.remove(context, book, input.secret);
        });
    }

    async #granting(context: Context, input: GrantInput): Promise<{ next: Book; scope: string }> {
        const book = await this.#read(context);
        if (!book.holds(input.secret)) {
            throw unknown.of(input.secret);
        }
        const scope = await proposed(this.#given, context, input);
        await this.#items.grantable(context, input.secret);
        return { next: book.grant(input.secret, input.to, scope), scope };
    }

    async grantPlan(context: Context, input: GrantInput): Promise<Plan> {
        const { scope } = await this.#granting(context, input);
        return {
            steps: [
                `ask you at this Mac to give ${recipient(scope)} the use of ${input.secret}`,
                'write the grant in the book of the vault',
            ],
            writes: [],
        };
    }

    async grant(context: Context, input: GrantInput): Promise<Granted> {
        return await this.#alone(async () => {
            const { next, scope } = await this.#granting(context, input);
            await approve(
                this.#given,
                context,
                `give ${recipient(scope)} the use of the secret ${input.secret}`,
            );
            if (
                this.#given.access !== undefined &&
                (await proposed(this.#given, context, input)) !== scope
            ) {
                throw noPresence.of(input.to);
            }
            await this.#items.grantable(context, input.secret);
            await this.#write(context, next);
            return { secret: input.secret, to: input.to };
        });
    }

    async revokePlan(context: Context, input: RevokeInput): Promise<Plan> {
        const book = await this.#read(context);
        book.revoke(input.secret, input.from);
        return {
            steps: [`end the use of ${input.secret} by ${input.from} in the book of the vault`],
            writes: [],
        };
    }

    async revoke(context: Context, input: RevokeInput): Promise<Revoked> {
        return await this.#alone(async () => {
            const book = await this.#read(context);
            const next = book.revoke(input.secret, input.from);
            await this.#write(context, next);
            return { secret: input.secret, from: input.from };
        });
    }

    // invariant: forgetting takes every item of the program's service from the keychain, in one change of the vault, and
    // says how many went; the book is left, since it lies in the memory the uninstall takes away. It is asked by this
    // Mac's own engine alone: asked through the link, it is refused before the keychain is reached.
    async forget(context: Context): Promise<number> {
        if (presentedBy(context) !== undefined) {
            throw far.of('the items of Spwn');
        }
        return await this.#alone(async () => {
            try {
                return await this.#given.keychain.forget(context);
            } catch (error) {
                throw noKeychain.because('the items of Spwn', error);
            }
        });
    }

    // invariant: a machine deleted loses its grants in one change of the vault, so a grant asked before the delete and
    // waiting on the owner is written before they go, never after; the machines of this Mac are read inside that change,
    // as a grant reads them, and one there again under the id keeps the book as it is (FORGET-NAMED-DOCS).
    async unnamed(context: Context, creation: string): Promise<number> {
        const { machines, shelf } = this.#given;
        const there =
            machines ?? (async (): Promise<readonly string[]> => await Promise.resolve([]));
        const naming = { held: there, shelf, unnamed };
        return await this.#alone(async () => await unnamedIn(naming, context, creation));
    }

    async deliver(context: Context, machine: string, name: string): Promise<Value> {
        if (presentedBy(context) !== undefined) {
            throw far.of(`${name} to ${machine}`);
        }
        await local(this.#given, context, machine);
        if (this.#given.access !== undefined || this.#given.keychain.requiresTarget === true) {
            throw notGranted.of(name);
        }
        return await this.#alone(async () => {
            const book = await this.#read(context);
            book.grants(name, machine);
            return await this.#items.open(context, name);
        });
    }

    async start(context: Context, start: Start): Promise<void> {
        const request = { ...start };
        const before = await this.#read(context);
        const scope = await checked(this.#given, context, request, before);
        await this.#items.grantable(context, request.name);
        await approve(
            this.#given,
            context,
            `give ${recipient(scope)} the use of the secret ${request.name}`,
        );
        await this.#alone(async () => {
            const book = await this.#read(context);
            await consume(this.#given, context, request, { book, items: this.#items, scope });
        });
    }
}
