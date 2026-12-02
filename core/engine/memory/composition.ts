import { bind } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Shelf, Store } from '../../kernel/record/record.ts';
import { empty, print } from './contract/memory.ts';
import type { Place, Step } from './contract/memory.ts';
import { Held } from './internal/application/held.ts';
import { Memory as Answers, nothing } from './internal/application/memory.ts';
import type { Driver } from './internal/infrastructure/sqlite/driver.ts';
import { read } from './internal/infrastructure/sqlite/read.ts';
import { open } from './internal/infrastructure/sqlite/sqlite.ts';

export { disk } from './internal/infrastructure/sqlite/driver.ts';
export type { Driver } from './internal/infrastructure/sqlite/driver.ts';

// value: what the engine hands the memory: every store a brick declared, the chain of steps the file runs, and the
// driver that reaches its database, which a shipped program names at its composition root as `disk`.
export type Given = {
    readonly chain: readonly Step[];
    readonly driver: Driver;
    readonly stores: readonly Store[];
};

// value: the memory as the engine holds it: its calls, the shelf the books of the bricks are opened on, and its
// opening, in the place the engine holds by a descriptor, which answers what closes it; the calls that answer with no
// engine, `memory.dump` alone, on the memory read in the place its reader holds, or on nothing when there is none; and
// the names of the calls `recall` answers, known before anything is read.
export type Memory = {
    readonly calls: readonly Handler[];
    readonly open: (place: Place) => Promise<() => Promise<void>>;
    readonly recall: (
        place: Place | undefined,
    ) => Promise<readonly [calls: readonly Handler[], closed: () => Promise<void>]>;
    readonly recalled: readonly string[];
    readonly shelf: Shelf;
};

// invariant: every process of the program composes the memory, and none writes it but the engine, once it holds its
// folder and its lock: until then each call is refused as closed. With no engine, the command line reads it alone,
// holding that lock itself, and answers its dump.
export function compose(given: Given): Memory {
    const held = new Held();
    const memory = new Answers(given.stores, held);
    return {
        calls: [
            bind(print, async (context, input) => await memory.dump(context, input)),
            bind(empty, async (context, input) => await memory.reset(context, input)),
        ],
        open: async (place) => {
            const shelf = await open(place, given.chain, given.driver);
            held.hold(shelf);
            return async () => {
                held.hold(undefined);
                await shelf.close();
            };
        },
        recall: async (place) => {
            const [shelf, found] =
                place === undefined
                    ? [undefined, false]
                    : await read(place, given.chain, given.driver);
            const reading = new Answers(
                given.stores,
                found && shelf !== undefined ? shelf : nothing,
            );
            const closed = async (): Promise<void> => {
                await shelf?.close();
            };
            return [
                [bind(print, async (context, input) => await reading.dump(context, input))],
                closed,
            ];
        },
        recalled: [print.name],
        shelf: held,
    };
}
