import { marshal } from '@spwn/core/kernel/call/json';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { Book } from '@spwn/core/kernel/record/record';
import { unfit } from '@spwn/core/kernel/record/record';
import { screen } from '@spwn/core/kernel/secret/screen';

import { document, lines, unread } from '../../contract/journal.ts';
import type { Line, ShowInput, Shown } from '../../contract/journal.ts';
import { forgotten, keyOf, lineOf, oldest } from './line.ts';

// value: how many appends pass between two passes that forget what the journal no longer keeps.
const every = 256;

// value: the time a line holds, read back: its fraction cut to the milliseconds a date holds.
function endedAt(line: Line): number {
    return Date.parse(line.at.replace(/(?<millis>\.\d{3})\d+/u, '$<millis>'));
}

// value: the journal on the store it is handed, read on the clock it is handed.
export class Journal {
    readonly #book: Book<Line>;
    readonly #now: () => Date;
    #appended = 0;

    constructor(given: { readonly book: Book<Line>; readonly now: () => Date }) {
        this.#book = given.book;
        this.#now = given.now;
    }

    // invariant: an act is one row, added and never rewritten, and a line that holds a shape of a secret is refused
    // before it is written, so no memory ever keeps one. The first append of a process, then one in `every`, forgets
    // what the journal no longer keeps, so it never grows past its bound by more than `every` lines.
    async keep(context: Context, name: string, ended: unknown): Promise<void> {
        const now = this.#now();
        const line = lineOf(now, name, ended);
        if (line === undefined) {
            return;
        }
        const text = marshal({ kind: document.kind, ...line });
        if (screen(text)[1]) {
            throw unfit.of(`${lines.name}: a line holds the shape of a secret`);
        }
        const rank = this.#appended;
        this.#appended += 1;
        await this.#book.put(context, keyOf(now, rank), new TextEncoder().encode(text));
        if (rank % every === 0) {
            await this.#forget(context, now);
        }
    }

    async #forget(context: Context, now: Date): Promise<void> {
        const [entries, damaged] = await this.#book.list(context);
        const keys = [...entries.map((entry) => entry.key), ...damaged].toSorted();
        for (const key of forgotten(now, keys)) {
            await this.#book.delete(context, key);
        }
    }

    async show(context: Context, input: ShowInput): Promise<Shown> {
        const from = oldest(this.#now(), input.since);
        const read = await this.#book.list(context).catch((error: unknown) => {
            throw unread.because('the journal', error);
        });
        const [entries, damaged] = read;
        return {
            lines: entries
                .filter((entry) => !(endedAt(entry.document) < from.getTime()))
                .map((entry) => entry.document),
            damaged,
        };
    }
}
