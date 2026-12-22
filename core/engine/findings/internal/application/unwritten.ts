import type { Context } from '../../../../kernel/confirmation/context.ts';
import { admittedFor } from '../../../device/contract/presented.ts';
import { unwritten } from '../domain/rank.ts';
import type { Draft } from '../domain/rank.ts';

// invariant: an act whose line the journal did not keep is held here for as long as the engine runs, and in no store:
// the memory that lost the line is the one a store would be written to. Each call is one need, its count part of its
// words, so one cleared is listed again when the next line is lost. A Mac that asks over the link is not told.
export class Unwritten {
    readonly #lost = new Map<
        string,
        { readonly done: boolean; readonly name: string; times: number }
    >();

    add(name: string, done: boolean): void {
        const key = `${name}\n${String(done)}`;
        const held = this.#lost.get(key) ?? { done, name, times: 0 };
        held.times += 1;
        this.#lost.set(key, held);
    }

    needs(context: Context): readonly Draft[] {
        return admittedFor(context) === undefined
            ? [...this.#lost.values()].map(({ done, name, times }) => unwritten(name, done, times))
            : [];
    }
}
