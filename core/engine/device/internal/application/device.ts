import { marshal } from '../../../../kernel/call/json.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Address, Reached } from '../../contract/address.ts';
import { bookOf } from '../../contract/device.ts';
import type {
    Entry,
    ForgetInput,
    Forgot,
    Keyed,
    Listing,
    PairInput,
    Row,
    ShowInput,
    Shown,
} from '../../contract/device.ts';
import {
    channelOff,
    duplicate,
    noKey,
    noPresence,
    presenceRefused,
    unattended,
    unchecked,
    unknown,
    unpaired,
} from '../../contract/modes.ts';
import { Book, maxGeneration, message, next } from '../domain/book.ts';
import { byPoints, channels, encoded, named, publicOf, read } from '../domain/key.ts';
import type { Fingerprint } from '../domain/key.ts';
import { accepted, declined } from './gateway/gateway.ts';
import { bookKey, rowOf, rows, Trust } from './trust.ts';
import type { Given, Standing } from './trust.ts';

const encoder = new TextEncoder();
// value: a moment as Go's `time.RFC3339` writes it in UTC, truncated to the second.
function rfc3339(moment: Date): string {
    return `${moment.toISOString().slice(0, 19)}Z`;
}

function generationAfter(standing: Standing): bigint {
    const book =
        standing.book.generation < maxGeneration ? standing.book.generation : maxGeneration;
    return next(standing.head.generation > book ? standing.head.generation : book);
}

export class Devices {
    readonly #given: Given;
    readonly #trust: Trust;
    // invariant: one change of the book at a time: a pairing and a forgetting read the head, write it, then write the
    // book, and none interleaves with another.
    #changing: Promise<void> = Promise.resolve();

    constructor(given: Given) {
        this.#given = given;
        this.#trust = new Trust(given);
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

    async link(context: Context, name: string): Promise<Address> {
        if (isWithheld(context)) {
            throw unattended.of('devices.link');
        }
        named(name);
        return await this.#alone(async () => {
            const listed = await this.list(context);
            if ([...listed.devices, ...(listed.linked ?? [])].some((row) => row.name === name)) {
                throw duplicate.of(name);
            }
            return await this.#given.routes.add(context, name);
        });
    }
    async reach(context: Context, name: string): Promise<Reached> {
        return await this.#given.routes.reach(context, name, await this.list(context));
    }
    async list(context: Context): Promise<Listing> {
        const { broken, own, standing, trusted } = await this.#trust.trusted(context);
        const linked = await this.#given.routes.list(context);
        return {
            ...(linked.length ? { linked } : {}),
            fingerprint: own,
            changed: standing.changed,
            unchecked: standing.unchecked,
            devices: rows(trusted),
            broken: rows(broken),
        };
    }

    async show(context: Context, input: ShowInput): Promise<Shown> {
        const { own, trusted } = await this.#trust.trusted(context);
        if (input.device === '') {
            return {
                name: await this.#given.named(context),
                this: true,
                fingerprint: own,
                channels: this.#given.families().toSorted(byPoints),
                paired: '',
            };
        }
        const found = trusted.find((entry) => entry.name === input.device);
        if (found === undefined) {
            throw unknown.of(input.device);
        }
        const row = rowOf(found);
        return {
            name: row.name,
            this: false,
            fingerprint: row.fingerprint,
            channels: row.channels,
            paired: row.paired,
        };
    }

    async #seal(context: Context, entry: Entry): Promise<Entry> {
        let signature: Uint8Array;
        try {
            signature = await this.#given.key.sign(context, message(this.#given.crypto, entry));
        } catch (error) {
            throw noKey.because('this Mac', error);
        }
        return { ...entry, seal: encoded(signature) };
    }

    async #ask(context: Context, name: string, reason: string): Promise<void> {
        const answer = await this.#given.presence.ask(context, reason);
        if (answer !== accepted) {
            throw answer === declined ? presenceRefused.of(name) : noPresence.of(name);
        }
    }

    // invariant: a device is let in only by the owner present at this Mac: its name, its key and its channels are read
    // first, then this Mac's key, then the head; the owner is asked every time, and the entry is sealed by this Mac's
    // device key only once the owner accepts. The head is written before the book, so a write cut short leaves a book
    // the head no longer anchors, trusted nowhere, and never a book no head vouches for. A book this Mac did not write
    // starts again from nothing: none of it is ever sealed again.
    async pair(context: Context, input: PairInput): Promise<Row> {
        named(input.name);
        const fingerprint = read(this.#given.crypto, input.key, input.name);
        const chosen = channels(input.channels, this.#given.families());
        const line = await this.#trust.own(context);
        const own = publicOf(this.#given.crypto, line);
        return await this.#alone(async () => {
            const standing = await this.#trust.stand(context);
            if (standing.unchecked) {
                throw unchecked.of(input.name);
            }
            if (await this.#given.routes.has(context, input.name)) {
                throw duplicate.of(input.name);
            }
            const base = standing.changed ? new Book(this.#given.crypto) : standing.book;
            const entry: Entry = {
                name: input.name,
                fingerprint,
                channels: chosen,
                added: rfc3339(this.#given.clock.now()),
                seal: '',
            };
            const admitted = base.admit(entry, own?.fingerprint ?? '', own?.point);
            await this.#ask(
                context,
                input.name,
                `let ${input.name} (${fingerprint}) into this Mac by ${chosen.join(', ')}`,
            );
            const sealedEntry = await this.#seal(context, entry);
            const generation = generationAfter(standing);
            await this.#write(
                context,
                admitted.with(generation, [...admitted.devices.slice(0, -1), sealedEntry]),
            );
            return rowOf(sealedEntry);
        });
    }

    // invariant: a forgotten device reaches nothing from the write on: its entry leaves the book, and the head moves, so
    // a copy of the book from before the forgetting, written back, is anchored by no head and trusted nowhere.
    async forget(context: Context, input: ForgetInput): Promise<Forgot> {
        return await this.#alone(async () => {
            const standing = await this.#trust.stand(context);
            if (
                (await this.#given.routes.has(context, input.device)) &&
                !standing.book.devices.some((row) => row.name === input.device)
            ) {
                await this.#given.routes.book.delete(context, input.device);
                return { name: input.device };
            }
            if (standing.unchecked) {
                throw unchecked.of(input.device);
            }
            if (standing.changed) {
                throw unknown.of(input.device);
            }
            const [rest, forgot] = standing.book.forget(input.device);
            if (!forgot) {
                throw unknown.of(input.device);
            }
            await this.#write(context, rest.with(next(standing.head.generation)));
            return { name: input.device };
        });
    }

    async #write(context: Context, book: Book): Promise<void> {
        try {
            await this.#given.anchor.write(context, book.head());
        } catch (error) {
            throw unchecked.because('the head', error);
        }
        const document = marshal({ kind: bookOf.kind, ...book.document() });
        await this.#given.book.put(context, bookKey, encoder.encode(document));
        this.#trust.raise(book.generation);
    }

    // invariant: a far call is answered only for a key this Mac trusts, asked again at every call, never once for a
    // link: the key's fingerprint is held by a sealed entry of an anchored book, and the entry was paired for the
    // channel the call is of. A book that cannot be read admits nobody. The device is known by the name this Mac gave
    // it, never by one it says of itself.
    async admit(context: Context, line: string, channel: string): Promise<Row> {
        const device = await this.recognize(context, line);
        if (!device.channels.includes(channel)) {
            throw channelOff.of(`${device.name}: ${channel}`);
        }
        return device;
    }

    // invariant: a key is recognized only when a trusted entry of a book the keychain anchors holds it, whatever
    // channels it was paired for, and never when it is this Mac's own.
    async recognize(context: Context, line: string): Promise<Row> {
        let presented: Fingerprint;
        try {
            presented = read(this.#given.crypto, line, '');
        } catch {
            throw unpaired.of('');
        }
        let standing: Standing;
        try {
            standing = await this.#trust.stand(context);
        } catch (error) {
            throw unpaired.because(presented, error);
        }
        if (standing.unchecked || standing.changed) {
            throw unpaired.of(presented);
        }
        const own = await this.#trust.ownOrNone(context);
        if (own === undefined) {
            throw unpaired.of(presented);
        }
        const entry = standing.book.holder(presented, publicOf(this.#given.crypto, own)?.point);
        if (entry === undefined) {
            throw unpaired.of(presented);
        }
        return rowOf(entry);
    }

    // value: the public line of this Mac's device key; `device.no-key` on a Mac that holds none.
    async own(context: Context): Promise<string> {
        return await this.#trust.own(context);
    }

    // invariant: this Mac's device key is answered by its public line alone, which the key's door hands and the trust
    // reads whole, and the fingerprint of that line; nothing is signed, and the private half is never asked.
    async key(context: Context): Promise<Keyed> {
        const line = await this.#trust.own(context);
        return { key: line, fingerprint: publicOf(this.#given.crypto, line)?.fingerprint ?? '' };
    }

    // invariant: this Mac signs with its device key alone, and answers the public line it signed with beside the
    // signature; a Mac with no device key signs nothing.
    async sign(
        context: Context,
        signed: Uint8Array,
    ): Promise<readonly [line: string, signature: Uint8Array]> {
        const line = await this.#trust.own(context);
        try {
            return [line, await this.#given.key.sign(context, signed)];
        } catch (error) {
            throw noKey.because('this Mac', error);
        }
    }

    // value: a device this Mac trusts, by the name it gave it.
    async named(context: Context, name: string): Promise<Row> {
        const { trusted } = await this.#trust.trusted(context);
        const found = trusted.find((entry) => entry.name === name);
        if (found === undefined) {
            throw unknown.of(name);
        }
        return rowOf(found);
    }
}
