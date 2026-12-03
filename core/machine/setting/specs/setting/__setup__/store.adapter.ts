import type { Shelf, Values } from '../../../internal/application/gateway/contract.ts';
import type { Declared } from '../../../internal/domain/setting.ts';

// value: a shelf and its values held in memory.
export class Store implements Shelf, Values {
    readonly #declared: readonly Declared[];
    readonly #values = new Map<string, string>();

    constructor(...declared: readonly Declared[]) {
        this.#declared = declared;
    }

    readonly setting = async (name: string): Promise<readonly [Declared, boolean]> => {
        const found = this.#declared.find((one) => one.name === name);
        return await Promise.resolve(
            found === undefined ? [{ name: '', values: [] }, false] : [found, true],
        );
    };

    readonly set = async (machine: string, name: string, value: string): Promise<void> => {
        this.#values.set(`${machine}/${name}`, value);
        await Promise.resolve();
    };

    readonly get = async (machine: string, name: string): Promise<readonly [string, boolean]> => {
        const value = this.#values.get(`${machine}/${name}`);
        return await Promise.resolve(value === undefined ? ['', false] : [value, true]);
    };

    readonly unset = async (machine: string, name: string): Promise<void> => {
        this.#values.delete(`${machine}/${name}`);
        await Promise.resolve();
    };
}

// value: a store that reads, and refuses to keep a value while it is told to.
export class Refusing implements Shelf, Values {
    refuses = true;
    readonly #store = new Store();

    readonly setting = async (name: string): Promise<readonly [Declared, boolean]> =>
        await this.#store.setting(name);

    readonly set = async (machine: string, name: string, value: string): Promise<void> => {
        if (this.refuses) {
            throw new Error('the disk is full');
        }
        await this.#store.set(machine, name, value);
    };

    readonly get = async (machine: string, name: string): Promise<readonly [string, boolean]> =>
        await this.#store.get(machine, name);

    readonly unset = async (machine: string, name: string): Promise<void> => {
        await this.#store.unset(machine, name);
    };
}
