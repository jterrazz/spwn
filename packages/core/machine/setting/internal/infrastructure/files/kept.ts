import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Born, Data, Values } from '../../application/gateway/contract.ts';
import { missing, most, Store } from './store.ts';

// value: the folder of the data folder the values are kept in.
const folder = 'settings';

// value: the values of the settings an engine with no project keeps in its own data folder: one file of `settings` per
// creation of a machine, `<creation>.json`, so a machine renamed keeps its values and a machine made again under the
// same name starts with none. A data folder not made yet holds no values, and is made when a value is first written.
export class Kept implements Values {
    readonly #born: Born;
    readonly #data: Data;

    constructor(data: Data, born: Born) {
        this.#born = born;
        this.#data = data;
    }

    readonly all = async (machine: string): Promise<ReadonlyMap<string, string>> => {
        const context = background();
        const opened = await this.#data.open(context);
        return opened === undefined
            ? new Map()
            : await new Store(opened, folder).all(await this.#born(context, machine));
    };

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

// invariant: a creation deleted has its values forgotten, `<creation>.json`, read and removed through the door as it
// was read, and no other file. A data folder not made, or that kept no values, forgets nothing.
export async function forgotten(data: Data, context: Context, creation: string): Promise<void> {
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
    for (const name of names.filter((one) => one === `${creation}.json`)) {
        const path = `${folder}/${name}`;
        const read = await opened.read(context, path, most);
        await opened.remove(context, path, read.seen);
    }
}
