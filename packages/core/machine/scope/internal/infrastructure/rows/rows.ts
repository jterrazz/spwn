import { marshal } from '../../../../../kernel/call/json.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { damaged, declare, kept, open } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../../kernel/record/record.ts';
import { grantedDocument } from '../../../contract/scope.ts';
import type { Granted } from '../../../contract/scope.ts';
import type { Held, Rows } from '../../application/gateway.ts';

// value: the store of what each machine was given, one row by creation: a reset keeps it, a delete of its machine
// forgets it.
export const store = declare('machine.scopes', kept, grantedDocument, (key) => key);

const encoder = new TextEncoder();

export class Granting implements Rows {
    readonly #book: Book<Granted>;

    constructor(shelf: Shelf) {
        this.#book = open(store, grantedDocument, shelf);
    }

    // invariant: a row that names another creation than its key is as one that cannot be read.
    readonly read = async (context: Context, creation: string): Promise<Held> => {
        try {
            const [granted, found] = await this.#book.get(context, creation);
            return found && granted?.creation !== creation
                ? { damaged: true, granted: undefined }
                : { damaged: false, granted };
        } catch (error) {
            if (from(error).mode.code !== damaged.code) {
                throw error;
            }
            return { damaged: true, granted: undefined };
        }
    };

    readonly drop = async (context: Context, creation: string): Promise<void> => {
        await this.#book.delete(context, creation);
    };

    readonly write = async (context: Context, granted: Granted): Promise<void> => {
        const { kind } = grantedDocument;
        await this.#book.put(
            context,
            granted.creation,
            encoder.encode(marshal({ kind, ...granted })),
        );
    };
}
