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
import { Book, fromDocument, grantee, kind, named } from '../domain/book.ts';
import { approved, askable, living } from './access.ts';
import { here, local, noted } from './bounds.ts';
import { unnamed } from './carried.ts';
import { Changing } from './changing.ts';
import { entered, supportedInput } from './entry.ts';
import type { Clock, Field, Keychain, Presence, SignIns } from './gateway/gateway.ts';
import { Handing, waiting } from './handing.ts';
import type { Road } from './handing.ts';
import { Items } from './items.ts';
import { listed, unlisted } from './listed.ts';
import { bookKey, rfc3339, rowOf, written } from './store.ts';
import {
    addSteps,
    grantOf,
    grantSteps,
    reasonOf,
    removeSteps,
    revokeOf,
    revokeSteps,
    unwritten,
} from './told.ts';

// value: what the vault is handed: its book, its clock, the doors to this Mac, and the machines of this Mac, the one
// fleet a secret of this Mac may reach.
export type Given = Road & {
    readonly book: Stored<BookDocument>;
    readonly clock: Clock;
    readonly field: Field;
    readonly keychain: Keychain;
    readonly presence: Presence;
    readonly shelf: Shelf;
    readonly signIns: SignIns;
};

export class Vault {
    readonly #given: Given;
    readonly #handing: Handing;
    readonly #items: Items;
    readonly #changing = new Changing();

    constructor(given: Given) {
        this.#given = given;
        this.#items = new Items(given.book, given.keychain);
        this.#handing = new Handing(given, this.#items);
    }

    async #read(context: Context): Promise<Book> {
        const [document, found] = await this.#given.book.get(context, bookKey);
        return found && document !== undefined ? fromDocument(document) : new Book();
    }

    // invariant: a grant counts by the id it names, whatever creation or build wrote it, and a doubt counts as a secret.
    async holds(context: Context, creation: string): Promise<boolean> {
        try {
            const { secrets } = await this.#read(context);
            const granted = secrets.flatMap((entry) => entry.granted);
            return granted.some((one) => grantee(one) === grantee(creation));
        } catch {
            return true;
        }
    }

    async #write(context: Context, book: Book): Promise<void> {
        await this.#given.book.put(context, bookKey, written(book));
    }

    async list(context: Context): Promise<Listing> {
        here(context, 'the secrets');
        const book = await this.#read(context).catch(async (error: unknown) => {
            throw await unlisted(this.#items, context, error);
        });
        const from = { given: this.#given, handing: this.#handing, items: this.#items };
        return await listed(from, context, book);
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
        return await this.#changing.alone(context, async () => {
            const chosen = await this.#adding(context, input);
            const value = await this.#changing.asking(
                context,
                async (inside) => await entered(this.#given, inside, input),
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
                throw unwritten(input.name);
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
        return await this.#changing.alone(context, async () => {
            const book = await this.#read(context);
            const { secret } = input;
            const back = async (): Promise<readonly string[]> =>
                await this.#changing.asking(
                    context,
                    async (inside) =>
                        await this.#handing.takeBack(inside, secret, book.creations(secret)),
                );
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
        const runs = await this.#changing.asking(
            context,
            async (inside) => await this.#handing.fit(inside, input.to),
        );
        return { creation, next, runs };
    }

    async grantPlan(context: Context, input: GrantInput): Promise<Plan> {
        const { runs } = await this.#granting(context, input);
        return { steps: grantSteps(input.secret, input.to, runs), writes: [] };
    }

    // invariant: a machine is given the use of a secret only by the owner present at this Mac, asked every time, and only
    // a machine that lives on this Mac: the grant is of its creation, so no machine made later under its id holds it. It is
    // written before the value goes, so no machine holds one the book does not say.
    async grant(context: Context, input: GrantInput): Promise<Granted> {
        return await this.#changing.aloneAt(context, input.to, async () => {
            const { creation, next } = await this.#granting(context, input);
            await this.#changing.asking(context, async (inside) => {
                await approved(this.#given, inside, input, creation);
            });
            await this.#items.grantable(context, input.secret);
            await this.#write(context, next);
            if (await this.#given.guests.stopped(context, input.to)) {
                return grantOf(input, false);
            }
            const { secret } = input;
            return await this.#changing
                .asking(context, async (inside) => {
                    await this.#handing.hand(inside, secret, creation);
                })
                .then(() => grantOf(input, true))
                .catch((error: unknown) => grantOf(input, true, reasonOf(error)));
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
        return await this.#changing.aloneAt(context, input.from, async () => {
            const book = await this.#read(context);
            const next = book.revoke(input.secret, input.from);
            noted(context, revoke.name, input.secret, input.from);
            const given = book.creations(input.secret, input.from);
            const left = await this.#changing.asking(
                context,
                async (inside) => await this.#handing.takeBack(inside, input.secret, given),
            );
            await this.#write(context, next);
            return revokeOf(input, given.length > 0, left);
        });
    }

    // invariant: forgetting takes every item of the program's service from the keychain, in one change of the vault, and
    // says how many went; the book is left, since it lies in the memory the uninstall takes away. It is asked by this
    // Mac's own engine alone: asked through the link, it is refused before the keychain is reached.
    async forget(context: Context): Promise<number> {
        local(context, 'the items of Spwn');
        return await this.#changing.alone(context, async () => {
            try {
                return await this.#given.keychain.forget(context);
            } catch (error) {
                throw noKeychain.because('the items of Spwn', error);
            }
        });
    }

    // invariant: a machine deleted loses its grants in one change of the vault, so a grant asked before the delete and
    // waiting on the owner is written before they go, never after; the machines of this Mac are read inside that change,
    // as a grant reads them, and one there again under the id keeps the book as it is.
    async unnamed(context: Context, creation: string): Promise<number> {
        const { machines, shelf } = this.#given;
        const naming = {
            held: machines ?? (async () => await Promise.resolve([])),
            shelf,
            unnamed,
        };
        return await this.#changing.alone(
            context,
            async () => await unnamedIn(naming, context, creation),
        );
    }

    // invariant: a machine that just started is handed each secret granted to its creation, and a change of the vault never
    // crosses it: a question still open at this Mac, or a machine a change waits for, never holds the start, and the value
    // follows its answer. A
    // start asked through the link hands nothing. It answers why a secret granted there was not handed, naming none.
    async started(context: Context, machine: string): Promise<string | undefined> {
        const far = presentedBy(context) !== undefined;
        const handed = await this.#changing.handing(machine, async () => {
            const own = background();
            const read = async (): Promise<Book> => await this.#read(own);
            return { why: await this.#handing.handAll(own, machine, read, far) };
        });
        return handed === undefined ? waiting : handed.why;
    }
}
