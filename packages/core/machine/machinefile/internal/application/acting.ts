import type { Machine } from '../../../../extension/machine.ts';
import { applying } from '../../contract/modes.ts';

// invariant: one apply at a time per machine in this engine: an apply and an update each hold the machine while they
// act, and one asked while another holds it is refused in words that name who acts, before it reads or runs anything.
// The hold lives in this engine's memory: another engine process does not see it, nor a bake, which holds its own.
export class Acting {
    readonly #holders = new Map<string, string>();

    async held<T>(machine: Machine, who: string, act: () => Promise<T>): Promise<T> {
        const name = machine.name();
        const holder = this.#holders.get(name);
        if (holder !== undefined) {
            throw applying.of(`${name}: ${holder} runs on it now`);
        }
        this.#holders.set(name, who);
        try {
            return await act();
        } finally {
            this.#holders.delete(name);
        }
    }
}
