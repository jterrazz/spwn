import type { Shelf, Values } from '../../../internal/application/gateway/contract.ts';
import type { Declared } from '../../../internal/domain/setting.ts';

// value: a shelf and its values held in memory.
export class Store implements Shelf, Values {
    readonly #declared: readonly Declared[];
    readonly #values = new Map<string, string>();

    constructor(...declared: readonly Declared[]) {
        this.#declared = declared;
    }

    readonly names = async (): Promise<readonly string[]> =>
        await Promise.resolve(
            this.#declared.filter((one) => one.hidden !== true).map((one) => one.name),
        );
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
