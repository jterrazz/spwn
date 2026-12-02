import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { damaged, declare, kept, open } from '../../../../kernel/record/record.ts';
import type { Shelf, Book as Stored } from '../../../../kernel/record/record.ts';
import {
    bookOf,
    channelOff,
    noKey,
    noPresence,
    presenceRefused,
    rolledBack,
    unchecked,
    unknown,
    unpaired,
} from '../../contract/device.ts';
import type {
    BookDocument,
    Entry,
    ForgetInput,
    Forgot,
    Listing,
    PairInput,
    Row,
    ShowInput,
    Shown,
} from '../../contract/device.ts';
import { Book, fromDocument, maxGeneration, message, next, sealed } from '../domain/book.ts';
import type { Head } from '../domain/book.ts';
import { byPoints, channels, encoded, named, publicOf, read } from '../domain/key.ts';
import type { Crypto, Fingerprint } from '../domain/key.ts';
import { accepted, declined } from './gateway/gateway.ts';
import type { Anchor, Clock, Key, Presence } from './gateway/gateway.ts';

// value: the store of the book, one document under one key, so a pairing and a forgetting each write it whole. Only
// the owner can pair a device again, so a reset never reaches it.
export const store = declare('device.book', kept, bookOf);

const key = 'book';

const encoder = new TextEncoder();

export function openBook(shelf: Shelf): Stored<BookDocument> {
    return open(store, bookOf, shelf);
}

// value: what the brick is made of: its book, the cipher its key is judged by, its doors to this Mac, its clock, and
// the families of the calls the program answers, each a channel a device may be paired for.
export type Given = {
    readonly anchor: Anchor;
    readonly book: Stored<BookDocument>;
    readonly clock: Clock;
    readonly crypto: Crypto;
    readonly families: () => readonly string[];
    readonly key: Key;
    readonly presence: Presence;
};

// value: the book as this Mac stands with it: the book read, the head it is anchored by, whether the keychain
// answered, and whether the book changed outside Spwn.
type Standing = {
    readonly book: Book;
    readonly changed: boolean;
    readonly head: Head;
    readonly unchecked: boolean;
};

// value: the book's entries as this Mac trusts them, and this Mac's own fingerprint.
type Trusted = {
    readonly broken: readonly Entry[];
    readonly own: Fingerprint;
    readonly standing: Standing;
    readonly trusted: readonly Entry[];
};

const none: Head = { digest: '', generation: 0n };

function is(error: unknown, mode: Mode): boolean {
    return held(error)?.mode.code === mode.code;
}

function rowOf(entry: Entry): Row {
    return {
        name: entry.name,
        fingerprint: entry.fingerprint,
        channels: [...entry.channels],
        paired: entry.added,
    };
}

function rows(entries: readonly Entry[]): Row[] {
    return entries.map((one) => rowOf(one));
}

// value: a moment as Go's `time.RFC3339` writes it in UTC, truncated to the second.
function rfc3339(moment: Date): string {
    return `${moment.toISOString().slice(0, 19)}Z`;
}

export class Devices {
    readonly #given: Given;
    // invariant: one change of the book at a time: a pairing and a forgetting read the head, write it, then write the
    // book, and none interleaves with another.
    #changing: Promise<unknown> = Promise.resolve();
    // value: the highest generation of a book this engine found anchored or wrote whole, kept for the life of the
    // process: a head or a book below it was put back.
    #seen = 0n;

    constructor(given: Given) {
        this.#given = given;
    }

    #raise(generation: bigint): void {
        if (generation > this.#seen) {
            this.#seen = generation;
        }
    }

    async #alone<T>(step: () => Promise<T>): Promise<T> {
        const ran = this.#changing.then(step, step);
        this.#changing = ran.catch(() => undefined);
        return await ran;
    }

    async #own(context: Context): Promise<string> {
        let line: string;
        try {
            line = await this.#given.key.public(context);
        } catch (error) {
            throw is(error, noKey) ? error : noKey.because('this Mac', error);
        }
        if (publicOf(this.#given.crypto, line) === undefined) {
            throw noKey.of('this Mac');
        }
        return line;
    }

    async #read(context: Context): Promise<Book> {
        try {
            const [document, found] = await this.#given.book.get(context, key);
            return found && document !== undefined
                ? fromDocument(this.#given.crypto, document)
                : new Book(this.#given.crypto);
        } catch (error) {
            if (is(error, damaged)) {
                return new Book(this.#given.crypto, maxGeneration + 1n);
            }
            throw error;
        }
    }

    // invariant: a book is trusted only when the keychain answers with the head this Mac wrote for it; a book that is
    // damaged reads as one written outside Spwn, which nothing anchors. A head or a book whose generation is below the
    // highest this engine saw was put back, alone or with the other, and is refused whole, so a copy from before a
    // forgetting, written back with its own head, lets no device in again while the engine runs.
    async #stand(context: Context): Promise<Standing> {
        let head = none;
        let anchored = false;
        let answered = true;
        try {
            [head, anchored] = await this.#given.anchor.read(context);
        } catch {
            answered = false;
        }
        const book = await this.#read(context);
        const floor = this.#seen;
        if (book.generation < floor) {
            throw rolledBack.of(
                `the book at generation ${book.generation.toString()}, below ${floor.toString()}`,
            );
        }
        if (answered && head.generation < floor) {
            throw rolledBack.of(
                `the head at generation ${head.generation.toString()}, below ${floor.toString()}`,
            );
        }
        const changed = answered && !book.anchored(head, anchored);
        if (answered && !changed) {
            this.#raise(book.generation);
        }
        return { book, changed, head, unchecked: !answered };
    }

    async #trusted(context: Context): Promise<Trusted> {
        const standing = await this.#stand(context);
        const line = await this.#own(context).catch(() => undefined);
        const found = line === undefined ? undefined : publicOf(this.#given.crypto, line);
        const trusts = found !== undefined && !standing.unchecked && !standing.changed;
        const trusted: Entry[] = [];
        const broken: Entry[] = [];
        for (const entry of standing.book.devices) {
            if (trusts && sealed(this.#given.crypto, entry, found.point)) {
                trusted.push(entry);
            } else {
                broken.push(entry);
            }
        }
        return { broken, own: found?.fingerprint ?? '', standing, trusted };
    }

    async list(context: Context): Promise<Listing> {
        const { broken, own, standing, trusted } = await this.#trusted(context);
        return {
            fingerprint: own,
            changed: standing.changed,
            unchecked: standing.unchecked,
            devices: rows(trusted),
            broken: rows(broken),
        };
    }

    async show(context: Context, input: ShowInput): Promise<Shown> {
        const { own, trusted } = await this.#trusted(context);
        if (input.device === '') {
            return {
                name: '',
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

    // invariant: a device is let in only by the owner present at this Mac: its name, its key and its channels are read
    // first, then this Mac's key, then the head; the owner is asked every time, and the entry is sealed by this Mac's
    // device key only once the owner accepts. The head is written before the book, so a write cut short leaves a book
    // the head no longer anchors, trusted nowhere, and never a book no head vouches for. A book this Mac did not write
    // starts again from nothing: none of it is ever sealed again.
    async pair(context: Context, input: PairInput): Promise<Row> {
        named(input.name);
        const fingerprint = read(this.#given.crypto, input.key, input.name);
        const chosen = channels(input.channels, this.#given.families());
        const line = await this.#own(context);
        const own = publicOf(this.#given.crypto, line);
        return await this.#alone(async () => {
            const standing = await this.#stand(context);
            if (standing.unchecked) {
                throw unchecked.of(input.name);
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
            const answer = await this.#given.presence.ask(
                context,
                `let ${input.name} (${fingerprint}) into this Mac by ${chosen.join(', ')}`,
            );
            if (answer !== accepted) {
                throw answer === declined
                    ? presenceRefused.of(input.name)
                    : noPresence.of(input.name);
            }
            let signature: Uint8Array;
            try {
                signature = await this.#given.key.sign(context, message(entry));
            } catch (error) {
                throw noKey.because('this Mac', error);
            }
            const sealedEntry: Entry = { ...entry, seal: encoded(signature) };
            const book =
                standing.book.generation < maxGeneration ? standing.book.generation : maxGeneration;
            const generation = next(
                standing.head.generation > book ? standing.head.generation : book,
            );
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
            const standing = await this.#stand(context);
            if (standing.unchecked) {
                throw unchecked.of(input.device);
            }
            if (standing.changed) {
                throw unknown.of(input.device);
            }
            const [kept, forgot] = standing.book.forget(input.device);
            if (!forgot) {
                throw unknown.of(input.device);
            }
            await this.#write(context, kept.with(next(standing.head.generation)));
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
        await this.#given.book.put(context, key, encoder.encode(document));
        this.#raise(book.generation);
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
            standing = await this.#stand(context);
        } catch (error) {
            throw unpaired.because(presented, error);
        }
        if (standing.unchecked || standing.changed) {
            throw unpaired.of(presented);
        }
        const own = await this.#own(context).catch(() => undefined);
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
        return await this.#own(context);
    }

    // invariant: this Mac signs with its device key alone, and answers the public line it signed with beside the
    // signature; a Mac with no device key signs nothing.
    async sign(
        context: Context,
        signed: Uint8Array,
    ): Promise<readonly [line: string, signature: Uint8Array]> {
        const line = await this.#own(context);
        try {
            return [line, await this.#given.key.sign(context, signed)];
        } catch (error) {
            throw noKey.because('this Mac', error);
        }
    }

    // value: a device this Mac trusts, by the name it gave it.
    async named(context: Context, name: string): Promise<Row> {
        const { trusted } = await this.#trusted(context);
        const found = trusted.find((entry) => entry.name === name);
        if (found === undefined) {
            throw unknown.of(name);
        }
        return rowOf(found);
    }
}
