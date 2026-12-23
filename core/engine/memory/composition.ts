import { createHash } from 'node:crypto';

import { bind, bindPlan } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { marshal } from '../../kernel/call/json.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf, Store } from '../../kernel/record/record.ts';
import { wireShape } from '../../kernel/schema/schema.ts';
import type { Described } from '../../kernel/schema/schema.ts';
import { print as dumped, empty } from './contract/memory.ts';
import type { Place } from './contract/memory.ts';
import type { Lasting, Unread } from './internal/application/aside.ts';
import { Held } from './internal/application/held.ts';
import { Memory as Answers, nothing } from './internal/application/memory.ts';
import { releases } from './internal/domain/releases.ts';
import type { Release } from './internal/domain/releases.ts';
import { owed, shapes } from './internal/domain/shape.ts';
import type { Driver } from './internal/infrastructure/sqlite/driver.ts';
import { read } from './internal/infrastructure/sqlite/read.ts';
import { open } from './internal/infrastructure/sqlite/sqlite.ts';

export { disk } from './internal/infrastructure/sqlite/driver.ts';
export type { Lasting, Unread } from './internal/application/aside.ts';
export type { Driver } from './internal/infrastructure/sqlite/driver.ts';
export type { Place } from './contract/memory.ts';
export { released, releases } from './internal/domain/releases.ts';
export type { Release } from './internal/domain/releases.ts';
export { shapes } from './internal/domain/shape.ts';

// value: the print of one shape: its description as the oracle writes it as data, hashed, so two shapes print the
// same only when they are the same.
export function print(document: Described): string {
    const written = marshal(wireShape(document.describe(), 'null'));
    return createHash('sha256').update(written).digest('hex').slice(0, 16);
}

// value: the stamp a memory carries in its `user_version`: the shape of the memory, one line a store with its print,
// sorted and hashed into a whole number from 1 to 2^31 - 1, so two builds share a stamp only when they read one shape
// and no stamp is the 0 of a file never given its table.
export function stamp(table: ReadonlyMap<string, string> = shapes): number {
    const lines = [...table].map(([store, printed]) => `${store}=${printed}\n`).toSorted();
    const digest = createHash('sha256').update(lines.join('')).digest();
    return (digest.readUInt32BE(0) % 0x7f_ff_ff_ff) + 1;
}

// invariant: a kept store the table does not name, or whose print moved, refuses the program as it is composed.
export function check(stores: readonly Store[], table: ReadonlyMap<string, string> = shapes): void {
    owed(stores, table, print);
}

// value: what the engine hands the memory: every store a brick declared, and the driver that reaches its database,
// which a shipped program names at its composition root as `disk`; and the shape those stores are held to, the one of
// the program unless a proof hands its own.
export type Given = {
    readonly driver: Driver;
    // value: the vault's forgetting of the program's items in the keychain, which a fresh start asks first; none on a
    // computer with no keychain, where a fresh start empties the memory alone.
    readonly forget?: (context: Context) => Promise<number>;
    // value: the stores whose rows each stand alone, so one that cannot be read is set aside alone: an ordinary reset
    // leaves them even when the program declares them filled again, and a fresh start waits for what each still owes
    // outside the memory.
    readonly lasting?: readonly Lasting[];
    // value: the releases a memory is brought forward through, the program's unless a proof hands its own.
    readonly releases?: readonly Release[];
    readonly shapes?: ReadonlyMap<string, string>;
    readonly stores: readonly Store[];
};

// value: the memory as the engine holds it: its calls, the shelf the books of the bricks are opened on, and its
// opening, in the place the engine holds by a descriptor, which answers what closes it; the records it cannot read;
// the calls that answer with no engine, `memory.dump` alone, on the memory read in the place its reader holds, or on
// nothing when there is none; and the names of the calls `recall` answers, known before anything is read.
export type Memory = {
    readonly calls: readonly Handler[];
    readonly damaged: (context: Context) => Promise<readonly Unread[]>;
    readonly open: (place: Place) => Promise<() => Promise<void>>;
    readonly recall: (
        place: Place | undefined,
    ) => Promise<readonly [calls: readonly Handler[], closed: () => Promise<void>]>;
    readonly recalled: readonly string[];
    readonly shelf: Shelf;
};

// invariant: every process of the program composes the memory, and none writes it but the engine, once it holds its
// folder and its lock: until then each call is refused as closed. With no engine, the command line reads it alone,
// holding that lock itself, and answers its dump. Both open a memory of the stamp of this build alone.
export function compose(given: Given): Memory {
    const table = given.shapes ?? shapes;
    check(given.stores, table);
    const held = new Held();
    const memory = new Answers(given.stores, held, given.forget, given.lasting);
    const stamped = stamp(table);
    const ledger = given.releases ?? releases;
    return {
        calls: [
            bind(dumped, async (context, input) => await memory.dump(context, input)),
            bindPlan(
                empty,
                async (context, input) => await memory.reset(context, input),
                async (context, input) => await memory.plan(context, input),
            ),
        ],
        damaged: async (context) => await memory.damaged(context),
        open: async (place) => {
            const shelf = await open(place, stamped, given.driver, ledger);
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
                    : await read(place, stamped, given.driver, ledger);
            const reading = new Answers(
                given.stores,
                found && shelf !== undefined ? shelf : nothing,
            );
            const closed = async (): Promise<void> => {
                await shelf?.close();
            };
            return [
                [bind(dumped, async (context, input) => await reading.dump(context, input))],
                closed,
            ];
        },
        recalled: [dumped.name],
        shelf: held,
    };
}
