import { strict } from '../../../../../extension/strict.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { declare, open, refillable } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../../kernel/record/record.ts';
import { Document, label, object, required, string } from '../../../../../kernel/schema/schema.ts';
import { saved } from '../../domain/results.ts';
import type { Saved } from '../../domain/results.ts';

type RecordOfChecks = { readonly result: string };
const text = string();
const document = new Document<RecordOfChecks>({
    address: 'packages/core/machine/checks/README.md',
    kind: 'last-checks',
    root: object('last checks', 'The last observations of one machine.', {
        result: required(text, 'The dated rows of the last checks as JSON.', label),
    }),
});
export const store = declare('checks.last', refillable, document, (key) => key);

function read(record: RecordOfChecks | undefined): Saved | undefined {
    return record === undefined ? undefined : strict(record.result, saved);
}

export class Results {
    readonly #book: Book<RecordOfChecks>;
    constructor(shelf: Shelf) {
        this.#book = open(store, document, shelf);
    }
    async get(context: Context, key: string): Promise<Saved | undefined> {
        const [current] = await this.#book.get(context, key);
        return read(current);
    }
    async amend(
        context: Context,
        key: string,
        change: (current: Saved | undefined) => Saved,
    ): Promise<void> {
        await this.#book.amend(context, key, (current) => {
            const result = marshal(change(read(current)));
            return new TextEncoder().encode(marshal({ kind: document.kind, result }));
        });
    }
}
