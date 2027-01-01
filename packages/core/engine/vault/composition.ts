import { bind, bindPlan } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { foreseen } from '../../kernel/call/foreseen.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import type { FieldDoor, KeychainDoor, Runner } from '../system/contract/local.ts';
import { add, grant, list, remove, revoke } from './contract/vault.ts';
import type { Machines } from './internal/application/access.ts';
import type {
    Clock,
    Field,
    Keychain,
    Presence,
    SignIns,
} from './internal/application/gateway/gateway.ts';
import { noGuests } from './internal/application/gateway/guests.ts';
import type { Guests } from './internal/application/gateway/guests.ts';
import type { Limit } from './internal/application/handing.ts';
import { openBook } from './internal/application/store.ts';
import { Vault as Secrets } from './internal/application/vault.ts';
import {
    field as noField,
    keychain as noKeychain,
    presence as noPresence,
    signIns as noSignIns,
} from './internal/infrastructure/absent/absent.ts';
import { hidden } from './internal/infrastructure/entry/entry.ts';
import { File } from './internal/infrastructure/keychain/keychain.ts';
import { sheetOf } from './internal/infrastructure/presence/presence.ts';

// value: the doors of the vault to this Mac, as whoever composes it hands them: the keychain that keeps each value,
// the field a value is typed in, this Mac's own sign-in to each service, and the sheet that asks its owner.
export type {
    Added,
    Answer,
    Clock,
    Field,
    Keychain,
    Presence,
    SignIns,
} from './internal/application/gateway/gateway.ts';

export type { Guests } from './internal/application/gateway/guests.ts';

export {
    absent,
    accepted,
    declined,
    different,
    kept,
    taken,
    unread,
} from './internal/application/gateway/gateway.ts';

// value: the store of the book, which the engine hands the memory with every store a brick declares.
export { store } from './internal/application/store.ts';

// value: what a change of a machine's id moves of the book: no grant of a creation.
export { carried } from './internal/application/carried.ts';

// value: what a machine deleted takes of the book: every grant it held.
export { unnamed } from './internal/application/carried.ts';

// value: the keychain of this Mac in the file at path, a whole path, reached through the door's keychain acts it is
// handed, which reach the program's items alone and never draw a prompt: the login keychain the engine opens, or a
// keychain a proof made for itself.
export function keychainFile(door: KeychainDoor, path: string): Keychain {
    return new File(door, path);
}

// value: the field of this Mac a value is typed in, hidden as it is typed, shown through the door it is handed.
export function typedIn(door: FieldDoor): Field {
    return hidden(door);
}

// value: the sheet of this Mac that asks its owner, Touch ID or the account's password, run through the programs it
// is handed.
export function sheet(programs: Runner): Presence {
    return sheetOf(programs);
}

// value: what the engine hands the vault: the shelf of its memory, its clock, the machines of this Mac, and the doors
// to this Mac; a door left out is the one of a Mac that reaches none. The limit of a list is this computer's own time
// unless one is given.
export type Given = Machines & {
    readonly clock: Clock;
    readonly field?: Field;
    readonly guests?: Guests;
    readonly keychain?: Keychain;
    readonly limit?: (time: number) => Limit;
    readonly presence?: Presence;
    readonly shelf: Shelf;
    readonly signIns?: SignIns;
};

// value: the vault as the engine holds it: its calls, the handing of what a machine of this Mac was granted, which the
// engine asks as one started and which answers why one was not handed, the forgetting of every item it keeps in the keychain, which the uninstall asks,
// with how many went, and the grants of a machine deleted taken out of the book, which the delete asks, with how many
// rows went.
export type Vault = {
    readonly calls: readonly Handler[];
    // value: says when the book was written, so a secret may be another machine's, until what it answers is called.
    readonly changed: (told: () => void) => () => void;
    readonly forget: (context: Context) => Promise<number>;
    // value: whether a machine holds a secret, by its creation; a book that cannot be read says that it does.
    readonly holds: (context: Context, creation: string) => Promise<boolean>;
    readonly started: (context: Context, machine: string) => Promise<string | undefined>;
    readonly unnamed: (context: Context, creation: string) => Promise<number>;
};

// invariant: the vault is composed whole with no door to this Mac: it then keeps no value, asks nobody, and gives no
// secret to any machine.
export function compose(given: Given): Vault {
    const told = new Set<() => void>();
    const vault = new Secrets({
        book: openBook(given.shelf, () => {
            for (const each of told) {
                each();
            }
        }),
        clock: given.clock,
        creation: given.creation,
        field: given.field ?? noField,
        guests: given.guests ?? noGuests,
        keychain: given.keychain ?? noKeychain,
        limit: given.limit,
        denied: given.denied,
        machines: given.machines,
        presence: given.presence ?? noPresence,
        shelf: given.shelf,
        signIns: given.signIns ?? noSignIns,
    });
    return {
        calls: [
            bind(list, async (context) => await vault.list(context)),
            bindPlan(
                add,
                async (context, input) => await vault.add(context, input),
                async (context, input) => await vault.addPlan(context, input),
            ),
            bindPlan(
                remove,
                async (context, input) => await vault.remove(context, input),
                async (context, input) => await vault.removePlan(context, input),
                async (context, input) =>
                    await foreseen(context, async (on) => await vault.removePlan(on, input)),
            ),
            bindPlan(
                grant,
                async (context, input) => await vault.grant(context, input),
                async (context, input) => await vault.grantPlan(context, input),
            ),
            bindPlan(
                revoke,
                async (context, input) => await vault.revoke(context, input),
                async (context, input) => await vault.revokePlan(context, input),
                async (context, input) =>
                    await foreseen(context, async (on) => await vault.revokePlan(on, input)),
            ),
        ],
        changed: (each) => {
            told.add(each);
            return () => {
                told.delete(each);
            };
        },
        forget: async (context) => await vault.forget(context),
        holds: async (context, creation) => await vault.holds(context, creation),
        started: async (context, machine) => await vault.started(context, machine),
        unnamed: async (context, creation) => await vault.unnamed(context, creation),
    };
}
