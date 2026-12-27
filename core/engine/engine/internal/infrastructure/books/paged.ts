import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { historyKind } from '../../../contract/history.ts';
import type { Kept } from '../../../contract/history.ts';
import { paged, pageKey, pageOf } from '../../application/stores.ts';

const encoder = new TextEncoder();

// value: a history as the memory writes it: its kind, then the last documents it keeps.
export function written(documents: readonly string[]): Uint8Array {
    return encoder.encode(
        `{"kind":${JSON.stringify(historyKind)},"documents":${JSON.stringify(documents)}}`,
    );
}

// value: the pages the memory holds of a machine's history, by their numbers, the oldest first.
async function pagesIn(
    book: Book<Kept>,
    context: Context,
    machine: string,
): Promise<readonly number[]> {
    const keys = await book.projectedKeys(context);
    return keys
        .map((key) => pageOf(key))
        .filter((one) => one.machine === machine)
        .map((one) => one.page)
        .toSorted((a, b) => a - b);
}

// invariant: a long history writes again the last page alone, and starts one when it is full; a page goes once the
// pages after it hold all the history keeps. Each document is on the disk before its append answers, so a crash loses
// none of them, and a page that could not go is no failure of the append: the next full page takes it. A row written whole by an earlier build is its first page, full, and goes the same way.
export class Pages {
    readonly #book: Book<Kept>;
    readonly #last = new Map<string, number>();

    constructor(book: Book<Kept>) {
        this.#book = book;
    }

    async append(
        context: Context,
        machine: string,
        document: string,
        keeps: number,
    ): Promise<void> {
        const last = await this.#lastOf(context, machine);
        const [held] = await this.#book.get(context, pageKey(machine, last));
        const full = (held?.documents.length ?? 0) >= paged;
        const page = full ? last + 1 : last;
        await this.#book.amend(context, pageKey(machine, page), (current) =>
            written([...(current?.documents ?? []), document]),
        );
        this.#last.set(machine, page);
        if (full) {
            const upTo = page - 1 - Math.ceil((keeps - 1) / paged);
            await this.#dropped(context, machine, upTo).catch(() => undefined);
        }
    }

    async read(context: Context, machine: string): Promise<readonly string[]> {
        const documents: string[] = [];
        for (const page of await pagesIn(this.#book, context, machine)) {
            const [kept] = await this.#book.get(context, pageKey(machine, page));
            documents.push(...(kept?.documents ?? []));
        }
        return documents;
    }

    // value: the page written last: the one remembered while the memory still holds it, else the last the memory holds.
    async #lastOf(context: Context, machine: string): Promise<number> {
        const known = this.#last.get(machine);
        if (known !== undefined) {
            const [, found] = await this.#book.get(context, pageKey(machine, known));
            if (found) {
                return known;
            }
        }
        const pages = await pagesIn(this.#book, context, machine);
        return pages.at(-1) ?? 0;
    }

    async #dropped(context: Context, machine: string, upTo: number): Promise<void> {
        for (const page of await pagesIn(this.#book, context, machine)) {
            if (page <= upTo) {
                await this.#book.delete(context, pageKey(machine, page));
            }
        }
    }
}
