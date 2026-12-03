import { marshal } from '../../../../../kernel/call/json.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { declare, kept, open as opened } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../../kernel/record/record.ts';
import { namedDocument } from '../../../contract/setup.ts';
import type { Named } from '../../../contract/setup.ts';
import type { Name } from '../../application/gateway/gateway.ts';

// value: the store of the name of this Mac, one record under the key `this-mac`; a reset never reaches it.
export const store = declare('setup.name', kept, namedDocument);

const key = 'this-mac';

// value: the name of this Mac in the memory of the engine.
export class Names implements Name {
    readonly #book: Book<Named>;

    constructor(shelf: Shelf) {
        this.#book = opened(store, namedDocument, shelf);
    }

    readonly get = async (context: Context): Promise<readonly [string, boolean]> => {
        const [read, found] = await this.#book.get(context, key);
        return [read?.name ?? '', found];
    };

    readonly keep = async (context: Context, name: string): Promise<void> => {
        await this.#book.put(
            context,
            key,
            new TextEncoder().encode(marshal({ kind: namedDocument.kind, name })),
        );
    };
}
