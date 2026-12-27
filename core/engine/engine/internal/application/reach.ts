import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { forgettingAll, forgotten, unnamedIn } from '../../../../kernel/record/forgotten.ts';
import type { Counted, Unnamed } from '../../../../kernel/record/forgotten.ts';
import type { Shelf, Store } from '../../../../kernel/record/record.ts';
import { markedBy } from '../../../../kernel/secret/mark.ts';
import type { Device } from '../../../device/composition.ts';
import { unknown as unknownDevice } from '../../../device/contract/modes.ts';
import type { Last } from '../../../facts/contract/lasting.ts';
import type { Findings } from '../../../findings/composition.ts';
import {
    carried as findingsCarried,
    unnamed as findingsUnnamed,
} from '../../../findings/composition.ts';
import type { Link } from '../../../link/composition.ts';
import type { Memory } from '../../../memory/composition.ts';
import { carried as vaultCarried, unnamed as vaultUnnamed } from '../../../vault/composition.ts';
import type { Vault } from '../../../vault/composition.ts';
import { handedAt } from './handed.ts';
import { homedOf } from './handle.ts';
import type { Account } from './handle.ts';
import type { composeNotices } from './notices.ts';
import { carried as switchesCarried } from './rows.ts';
import type { Reach } from './spaces.ts';

// value: the bricks the engine composes after the parts it holds, which what the spaces are handed reads once they
// stand: the devices, the needs and the notices; what keeps the last word of a read of the engine's own; and what
// says that a read, by its name, answers no more what is there.
export type Late = {
    aged?: (read: string) => void;
    devices?: Device;
    last?: Last;
    link?: Link;
    needs?: Findings;
    notices?: ReturnType<typeof composeNotices>;
};

// value: the stores of the engine whose documents name machines inside them, each with what it takes out of a row
// once a machine is deleted, in the order a delete forgets them: the grants of the vault first, then the clears of the
// needs.
export const unnamings: readonly Unnamed[] = [vaultUnnamed, findingsUnnamed];

// invariant: a machine deleted is forgotten by every store whatever the others did: each of `unnamings` in its order,
// the vault's through the vault itself, under its own change, then every store keyed by the creation; the machines
// there are read under each forget.
export function forgettingAt(given: {
    readonly machines: (context: Context) => Promise<readonly string[]>;
    readonly shelf: () => Shelf;
    readonly stores: () => readonly Store[];
    readonly vault: Counted;
}): Reach['forget'] {
    return forgettingAll([
        ...unnamings.map((one): Counted =>
            one === vaultUnnamed
                ? given.vault
                : async (context, creation) =>
                      await unnamedIn(
                          { held: given.machines, shelf: given.shelf(), unnamed: one },
                          context,
                          creation,
                      ),
        ),
        async (context, creation) =>
            await forgotten(given.stores(), given.shelf(), context, creation),
    ]);
}

// invariant: the shelf of the memory is read at each use, and refuses until the engine composed the memory.
export function shelfOf(memory: { readonly remembered?: Memory }): () => Shelf {
    return () => {
        if (memory.remembered === undefined) {
            throw new TypeError('the memory is read before the engine composed it');
        }
        return memory.remembered.shelf;
    };
}

export function ready<T>(brick: T | undefined): T {
    if (brick === undefined) {
        throw new TypeError('a brick of the engine is asked before the engine composed it');
    }
    return brick;
}

// invariant: a paired Mac is one this Mac's book holds under the name; a name the book does not hold is no paired
// Mac, and any other failure of the book is said.
async function pairedOf(devices: Device, context: Context, name: string): Promise<boolean> {
    try {
        await devices.named(context, name);
        return true;
    } catch (error) {
        if (from(error).mode.code === unknownDevice.code) {
            return false;
        }
        throw error;
    }
}

// invariant: the key every mark of this engine is taken with is drawn once, when a private input is first marked, held
// here alone and gone with the engine; with no randomness handed, nothing private is marked, rather than by a sum.
function drawn(random: ((count: number) => Uint8Array) | undefined): () => Uint8Array {
    let key: Uint8Array | undefined;
    return () => {
        if (random === undefined) {
            throw new Error('this engine was handed no randomness, so it marks no private input');
        }
        key ??= random(32);
        return key;
    };
}

// value: what the machines of a space are composed on, beside the shelf and the pages the parts give: the carries of
// the engine's own stores that name a machine, what the vault hands a machine that started, the one clock, this Mac's device key, the book of
// paired Macs, and the notices, each read once the engine composed it. A machine renamed is followed by the choice of
// every terminal of this home, which names it; an engine with no home follows none.
export function reachOf(
    world: {
        readonly home?: Account | undefined;
        readonly random?: ((count: number) => Uint8Array) | undefined;
    },
    clock: { readonly now: () => Date },
    {
        follow,
        vault,
    }: Pick<Reach, 'follow'> & {
        readonly vault: () => Pick<Vault, 'started'>;
    },
    late: Late,
): Omit<Reach, 'forget' | 'pages' | 'shelf'> {
    const tell: Reach['tell'] = (title, body) => {
        late.notices?.tell(title, body);
    };
    return {
        aged: (read) => {
            late.aged?.(read);
        },
        carries: [switchesCarried, findingsCarried, vaultCarried],
        follow,
        homed: homedOf(world.home),
        mark: markedBy(drawn(world.random)),
        now: () => clock.now(),
        own: async (context) => await ready(late.devices).own(context),
        paired: async (context, name) => await pairedOf(ready(late.devices), context, name),
        sign: async (context, message) => await ready(late.devices).sign(context, message),
        started: handedAt(vault, tell),
        tell,
    };
}
