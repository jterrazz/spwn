import type { Files } from '../../../../../engine/system/contract/files.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Born, Values } from '../../application/gateway/contract.ts';
import { missing, most, Store } from './store.ts';

// value: the folder of the data folder the values are kept in.
const folder = 'settings';

// value: the values of the settings an engine with no project keeps in its own data folder (plan amendment 202): one
// file of `settings` per creation of a machine, `<creation>.json`, so a machine renamed keeps its values and a machine
// made again under the same name starts with none.
export class Kept implements Values {
    readonly #born: Born;
    readonly #store: Store;

    constructor(data: Files, born: Born) {
        this.#born = born;
        this.#store = new Store(data, folder);
    }

    readonly get = async (machine: string, name: string): Promise<readonly [string, boolean]> =>
        await this.#store.get(await this.#born(background(), machine), name);

    readonly set = async (machine: string, name: string, value: string): Promise<void> => {
        await this.#store.set(await this.#born(background(), machine), name, value);
    };

    readonly unset = async (machine: string, name: string): Promise<void> => {
        await this.#store.unset(await this.#born(background(), machine), name);
    };
}

// invariant: a machine deleted has the values of every creation of its id forgotten, `<id>@<made>.json` each, read
// and removed through the door as they were read; a creation is its id, an `@`, then when it was made, and an id holds
// no `@`, so no other machine's values are reached. A data folder that kept no values forgets nothing.
export async function forgotten(data: Files, context: Context, id: string): Promise<void> {
    let names: readonly string[];
    try {
        names = await data.list(context, folder);
    } catch (error) {
        if (missing(error)) {
            return;
        }
        throw error;
    }
    for (const name of names.filter((one) => one.startsWith(`${id}@`) && one.endsWith('.json'))) {
        const path = `${folder}/${name}`;
        const read = await data.read(context, path, most);
        await data.remove(context, path, read.seen);
    }
}
