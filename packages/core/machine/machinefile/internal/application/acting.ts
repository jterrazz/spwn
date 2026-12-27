import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { applying } from '../../contract/modes.ts';

// value: who acts on a machine now, an apply, an update or the night, and the context it acts in.
type Holder = { readonly who: string; readonly context: Context };

// invariant: one apply at a time per machine in this engine: an apply, an update and the night each hold the machine
// while they act, and one asked while another holds it is refused in words that name who acts, before it reads or
// runs anything; the night, which no one waits on, is not taken then and waits for a later beat (`taken`). What the
// holder runs itself, the night's own update and apply, in the context it holds the machine in, is that same act. The
// hold lives in this engine's memory: another engine process does not see it, nor a bake, which holds its own.
export class Acting {
    readonly #holders = new Map<string, Holder>();

    async held<T>(
        context: Context,
        machine: Machine,
        who: string,
        act: () => Promise<T>,
    ): Promise<T> {
        const name = machine.name();
        const holder = this.#holders.get(name);
        if (holder?.context === context) {
            return await act();
        }
        if (holder !== undefined) {
            throw applying.of(`${name}: ${holder.who} runs on it now`);
        }
        this.#holders.set(name, { context, who });
        try {
            return await act();
        } finally {
            this.#holders.delete(name);
        }
    }

    async taken(
        context: Context,
        machine: Machine,
        who: string,
        act: () => Promise<void>,
    ): Promise<boolean> {
        if (this.#holders.has(machine.name())) {
            return false;
        }
        await this.held(context, machine, who, act);
        return true;
    }
}
