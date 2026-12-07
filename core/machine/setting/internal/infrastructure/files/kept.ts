import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Born, Data, Values } from '../../application/gateway/contract.ts';
import { missing, most, Store } from './store.ts';

// value: the folder of the data folder the values are kept in.
const folder = 'settings';

// value: the values of the settings an engine with no project keeps in its own data folder (plan amendment 202): one
// file of `settings` per creation of a machine, `<creation>.json`, so a machine renamed keeps its values and a machine
// made again under the same name starts with none. A data folder not made yet holds no values, and is made when a
// value is first written.
export class Kept implements Values {
    readonly #born: Born;
    readonly #data: Data;

    constructor(data: Data, born: Born) {
        this.#born = born;
        this.#data = data;
    }

    readonly get = async (machine: string, name: string): Promise<readonly [string, boolean]> => {
        const context = background();
        const opened = await this.#data.open(context);
        if (opened === undefined) {
            return ['', false];
        }
        return await new Store(opened, folder).get(await this.#born(context, machine), name);
    };

    readonly set = async (machine: string, name: string, value: string): Promise<void> => {
        const context = background();
        const made = new Store(await this.#data.made(context), folder);
        await made.set(await this.#born(context, machine), name, value);
    };

    readonly unset = async (machine: string, name: string): Promise<void> => {
        const context = background();
        const made = new Store(await this.#data.made(context), folder);
        await made.unset(await this.#born(context, machine), name);
    };
}

// invariant: a machine deleted has the values of every creation of its id forgotten, `<id>@<made>.json` each, read
// and removed through the door as they were read; a creation is its id, an `@`, then when it was made, and an id holds
// no `@`, so no other machine's values are reached. A data folder not made, or that kept no values, forgets nothing.
export async function forgotten(data: Data, context: Context, id: string): Promise<void> {
    const opened = await data.open(context);
    if (opened === undefined) {
        return;
    }
    let names: readonly string[];
    try {
        names = await opened.list(context, folder);
    } catch (error) {
        if (missing(error)) {
            return;
        }
        throw error;
    }
    for (const name of names.filter((one) => one.startsWith(`${id}@`) && one.endsWith('.json'))) {
        const path = `${folder}/${name}`;
        const read = await opened.read(context, path, most);
        await opened.remove(context, path, read.seen);
    }
}
