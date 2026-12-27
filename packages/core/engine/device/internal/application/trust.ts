import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { damaged } from '../../../../kernel/record/record.ts';
import type { Book as Stored } from '../../../../kernel/record/record.ts';
import type { BookDocument, Entry, Hardware, Row } from '../../contract/device.ts';
import { noKey, otherBuild, rolledBack, unchecked } from '../../contract/modes.ts';
import { Book, fromDocument, maxGeneration, sealed } from '../domain/book.ts';
import type { Head } from '../domain/book.ts';
import { publicOf } from '../domain/key.ts';
import type { Crypto, Fingerprint } from '../domain/key.ts';
import type { routes } from './addresses.ts';
import type { Anchor, Clock, Key, Presence } from './gateway/gateway.ts';

// value: what the brick is made of: its book, the cipher its key is judged by, its doors to this Mac, its clock, the
// families of the calls the program answers, each a channel a device may be paired for, and the name this Mac's first
// run kept, '' while none is.
export type Given = {
    readonly hardware: ((context: Context) => Promise<Hardware>) | undefined;
    readonly routes: ReturnType<typeof routes>;
    readonly anchor: Anchor;
    readonly book: Stored<BookDocument>;
    readonly clock: Clock;
    readonly crypto: Crypto;
    readonly families: () => readonly string[];
    readonly key: Key;
    readonly named: (context: Context) => Promise<string>;
    readonly presence: Presence;
};

// value: the book as this Mac stands with it: the book read, the head it is anchored by, why the keychain did not
// answer, none when it did, and whether the book changed outside Spwn.
export type Standing = {
    readonly book: Book;
    readonly changed: boolean;
    readonly head: Head;
    readonly unchecked: Mode | undefined;
};

// value: the book's entries as this Mac trusts them, and this Mac's own fingerprint.
export type Trusted = {
    readonly broken: readonly Entry[];
    readonly own: Fingerprint;
    readonly standing: Standing;
    readonly trusted: readonly Entry[];
};

export const bookKey = 'book';

const none: Head = { digest: '', generation: 0n };

function is(error: unknown, mode: Mode): boolean {
    return held(error)?.mode.code === mode.code;
}

// invariant: a keychain that keeps the head from this build is told apart from one that does not answer, whoever asks.
export function unwritten(error: unknown): FailureError {
    return (is(error, otherBuild) ? otherBuild : unchecked).because('the head', error);
}

export function rowOf(entry: Entry): Row {
    return {
        name: entry.name,
        fingerprint: entry.fingerprint,
        channels: [...entry.channels],
        paired: entry.added,
    };
}

export function rows(entries: readonly Entry[]): Row[] {
    return entries.map((one) => rowOf(one));
}

export class Trust {
    readonly given: Given;
    // value: the highest generation of a book this engine found anchored or wrote whole, kept for the life of the
    // process: a head or a book below it was put back.
    #seen = 0n;

    constructor(given: Given) {
        this.given = given;
    }

    raise(generation: bigint): void {
        if (generation > this.#seen) {
            this.#seen = generation;
        }
    }

    async #lineOf(read: () => Promise<string | undefined>): Promise<string | undefined> {
        let line: string | undefined;
        try {
            line = await read();
        } catch (error) {
            throw is(error, noKey) ? error : noKey.because('this Mac', error);
        }
        if (line !== undefined && publicOf(this.given.crypto, line) === undefined) {
            throw noKey.of('this Mac');
        }
        return line;
    }

    // invariant: this Mac's key, made when it holds none yet: asked by an act, or by the engine as it opens to write its
    // line for ssh, never by a read nor a plan, since
    // a key is this Mac to every device that pairs it.
    async own(context: Context): Promise<string> {
        const line = await this.#lineOf(async () => await this.given.key.public(context));
        if (line === undefined) {
            throw noKey.of('this Mac');
        }
        return line;
    }

    // value: this Mac's key, and whether this asking made it.
    async made(context: Context): Promise<readonly [line: string, made: boolean]> {
        let made = false;
        const line = await this.#lineOf(async () => {
            made = await this.given.key.make(context);
            return await this.given.key.public(context);
        });
        return [line ?? '', made];
    }

    // value: the key this Mac holds, none when it holds none yet, and none is made.
    async kept(context: Context): Promise<string | undefined> {
        return await this.#lineOf(async () => await this.given.key.kept(context));
    }

    async ownOrNone(context: Context): Promise<string | undefined> {
        try {
            return await this.kept(context);
        } catch {
            return undefined;
        }
    }

    async #read(context: Context): Promise<Book> {
        try {
            const [document, found] = await this.given.book.get(context, bookKey);
            return found && document !== undefined
                ? fromDocument(this.given.crypto, document)
                : new Book(this.given.crypto);
        } catch (error) {
            if (is(error, damaged)) {
                return new Book(this.given.crypto, maxGeneration + 1n);
            }
            throw error;
        }
    }

    // invariant: a book is trusted only when the keychain answers with the head this Mac wrote for it; a book that is
    // damaged reads as one written outside Spwn, which nothing anchors. A head or a book whose generation is below the
    // highest this engine saw was put back, alone or with the other, and is refused whole, so a copy from before a
    // forgetting, written back with its own head, lets no device in again while the engine runs.
    async stand(context: Context): Promise<Standing> {
        let head = none;
        let anchored = false;
        let refusal: Mode | undefined;
        try {
            [head, anchored] = await this.given.anchor.read(context);
        } catch (error) {
            refusal = is(error, otherBuild) ? otherBuild : unchecked;
        }
        const answered = refusal === undefined;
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
            this.raise(book.generation);
        }
        return { book, changed, head, unchecked: refusal };
    }

    async trusted(context: Context): Promise<Trusted> {
        const standing = await this.stand(context);
        const line = await this.ownOrNone(context);
        const found = line === undefined ? undefined : publicOf(this.given.crypto, line);
        const trusts = found !== undefined && standing.unchecked === undefined && !standing.changed;
        const trusted: Entry[] = [];
        const broken: Entry[] = [];
        for (const entry of standing.book.devices) {
            if (trusts && sealed(this.given.crypto, entry, found.point)) {
                trusted.push(entry);
            } else {
                broken.push(entry);
            }
        }
        return { broken, own: found?.fingerprint ?? '', standing, trusted };
    }
}
