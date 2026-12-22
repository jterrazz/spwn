import type { Plan } from '../../../../kernel/call/call.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unnamedIn } from '../../../../kernel/record/forgotten.ts';
import type { Shelf, Book as Stored } from '../../../../kernel/record/record.ts';
import { presentedBy } from '../../../device/contract/presented.ts';
import { blank, duplicate, noKeychain, unknown } from '../../contract/modes.ts';
import { add, grant, revoke } from '../../contract/vault.ts';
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
import { Book, fromDocument, kind, named } from '../domain/book.ts';
import { fileOf } from '../domain/placing.ts';
import { approved, askable, grantedNow, living } from './access.ts';
import type { Machines } from './access.ts';
import { here, local, noted } from './bounds.ts';
import { unnamed } from './carried.ts';
import { entered, supportedInput } from './entry.ts';
import type { Clock, Field, Keychain, Presence, SignIns } from './gateway/gateway.ts';
import type { Guests } from './gateway/guests.ts';
import { Handing, waiting } from './handing.ts';
import { Items } from './items.ts';
import { bookKey, rfc3339, rowOf, written } from './store.ts';
import {
    addSteps,
    grantOf,
    grantSteps,
    reasonOf,
    removeSteps,
    revokeOf,
    revokeSteps,
} from './told.ts';

// value: what the vault is handed: its book, its clock, the doors to this Mac, and the machines of this Mac, the one
// fleet a secret of this Mac may reach.
export type Given = Machines & {
    readonly book: Stored<BookDocument>;
    readonly clock: Clock;
    readonly field: Field;
    readonly guests: Guests;
    readonly keychain: Keychain;
    readonly presence: Presence;
    readonly shelf: Shelf;
    readonly signIns: SignIns;
};

export class Vault {
    readonly #given: Given;
    readonly #handing: Handing;
    readonly #items: Items;
    // invariant: one change of the vault at a time: a value is kept, the book read and written, with none between.
    #changing: Promise<void> = Promise.resolve();
    // value: settled once the change under way asks the owner something, and made anew when he answered.
    #question = Promise.withResolvers<false>();

    constructor(given: Given) {
        this.#given = given;
        this.#items = new Items(given.book, given.keychain);
        this.#handing = new Handing(given, this.#items);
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

    async #asking<T>(step: () => Promise<T>): Promise<T> {
        this.#question.resolve(false);
        try {
            return await step();
        } finally {
            this.#question = Promise.withResolvers();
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
        here(context, 'the secrets');
        const book = await this.#read(context);
        const secrets: Row[] = [];
        for (const entry of book.secrets) {
            const granted = await grantedNow(this.#given, context, entry.granted);
            const file = granted.length === 0 ? {} : { file: fileOf(entry.name) };
            secrets.push({ ...rowOf(entry), granted, ...file });
        }
        return { secrets };
    }

    async #adding(context: Context, input: AddInput): Promise<string> {
        here(context, 'a new secret');
        named(input.name);
        const chosen = kind(input.kind);
        const book = await this.#read(context);
        if (book.holds(input.name)) {
            throw duplicate.of(input.name);
        }
        await supportedInput(this.#given, context, input);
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
            steps: [asked, ...addSteps(input.name)],
            writes: [],
        };
    }

    // invariant: a value is never an input of the call: it is typed at this Mac in the field it shows, or read from this
    // Mac's own sign-in, then kept in the keychain before the book names it, so the book never names a secret it does not
    // hold.
    async add(context: Context, input: AddInput): Promise<Row> {
        return await this.#alone(async () => {
            const chosen = await this.#adding(context, input);
            const value = await this.#asking(
                async () => await entered(this.#given, context, input),
            );
            if (value.empty()) {
                throw blank.of(input.name);
            }
            noted(context, add.name, input.name);
            await this.#items.keep(context, input.name, value);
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
                    `\`spwn vault list\` before you add or remove ${input.name} again`,
                );
            }
            return rowOf(next.find(input.name) ?? entry);
        });
    }

    async removePlan(context: Context, input: RemoveInput): Promise<Plan> {
        here(context, 'a secret to remove');
        const book = await this.#read(context);
        const entry = await this.#items.removal(context, book, input.secret);
        return {
            steps: removeSteps(input.secret, entry.ended, book.creations(input.secret)),
            writes: [],
        };
    }

    async remove(context: Context, input: RemoveInput): Promise<Removed> {
        here(context, 'a secret to remove');
        return await this.#alone(async () => {
            const book = await this.#read(context);
            const { secret } = input;
            const back = async (): Promise<readonly string[]> =>
                await this.#handing.takeBack(context, secret, book.creations(secret));
            return await this.#items.remove(context, book, secret, back);
        });
    }

    async #granting(
        context: Context,
        input: GrantInput,
    ): Promise<{ readonly creation: string; readonly next: Book; readonly runs: boolean }> {
        here(context, 'a grant');
        const book = await this.#read(context);
        if (!book.holds(input.secret)) {
            throw unknown.of(input.secret);
        }
        askable(context, input);
        const creation = await living(this.#given, context, input.to);
        noted(context, grant.name, input.secret, input.to);
        const next = book.grant(input.secret, creation);
        await this.#items.grantable(context, input.secret);
        return { creation, next, runs: await this.#handing.fit(context, input.to) };
    }

    async grantPlan(context: Context, input: GrantInput): Promise<Plan> {
        const { runs } = await this.#granting(context, input);
        return { steps: grantSteps(input.secret, input.to, runs), writes: [] };
    }

    // invariant: a machine is given the use of a secret only by the owner present at this Mac, asked every time, and only
    // a machine that lives on this Mac: the grant is of its creation, so no machine made later under its id holds it. It is
    // written before the value goes, so no machine holds one the book does not say.
    async grant(context: Context, input: GrantInput): Promise<Granted> {
        return await this.#alone(async () => {
            const { creation, next } = await this.#granting(context, input);
            await this.#asking(async () => {
                await approved(this.#given, context, input, creation);
            });
            await this.#items.grantable(context, input.secret);
            await this.#write(context, next);
            if (await this.#given.guests.stopped(context, input.to)) {
                return grantOf(input, false);
            }
            return await this.#handing.hand(context, input.secret, creation).then(
                () => grantOf(input, true),
                (error: unknown) => grantOf(input, true, reasonOf(error)),
            );
        });
    }

    async revokePlan(context: Context, input: RevokeInput): Promise<Plan> {
        here(context, 'a grant to revoke');
        const book = await this.#read(context);
        book.revoke(input.secret, input.from);
        const given = book.creations(input.secret, input.from);
        return { steps: revokeSteps(input.secret, input.from, given), writes: [] };
    }

    // invariant: the copy goes before the book forgets who held it, so a revocation cut half way finds it when asked again.
    async revoke(context: Context, input: RevokeInput): Promise<Revoked> {
        here(context, 'a grant to revoke');
        return await this.#alone(async () => {
            const book = await this.#read(context);
            const next = book.revoke(input.secret, input.from);
            noted(context, revoke.name, input.secret, input.from);
            const given = book.creations(input.secret, input.from);
            const left = await this.#handing.takeBack(context, input.secret, given);
            await this.#write(context, next);
            return revokeOf(input, given.length > 0, left);
        });
    }

    // invariant: forgetting takes every item of the program's service from the keychain, in one change of the vault, and
    // says how many went; the book is left, since it lies in the memory the uninstall takes away. It is asked by this
    // Mac's own engine alone: asked through the link, it is refused before the keychain is reached.
    async forget(context: Context): Promise<number> {
        local(context, 'the items of Spwn');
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
        const naming = { held: machines ?? (async () => await Promise.resolve([])), shelf, unnamed };
        return await this.#alone(async () => await unnamedIn(naming, context, creation));
    }

    // invariant: a machine that just started is handed each secret granted to its creation, and a change of the vault never
    // crosses it: a question still open at this Mac never holds the start, and the value follows its answer. A
    // start asked through the link hands nothing. It answers why the first secret not handed was not, naming none.
    async started(context: Context, machine: string): Promise<string | undefined> {
        if (presentedBy(context) !== undefined) {
            return undefined;
        }
        const begun = Promise.withResolvers<true>();
        const handed = this.#alone(async () => {
            begun.resolve(true);
            const own = background();
            return await this.#handing.handAll(own, machine, async () => await this.#read(own));
        });
        const next = await Promise.race([begun.promise, this.#question.promise]);
        return next ? await handed : waiting;
    }
}
