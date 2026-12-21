import { bind, bindPlan } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import type { Value } from '../../kernel/secret/value.ts';
import type { KeychainDoor, Runner } from '../system/contract/local.ts';
import { add, grant, list, remove, revoke } from './contract/vault.ts';
import type { Access, Start } from './internal/application/access.ts';
import type {
    Clock,
    Field,
    Keychain,
    Presence,
    SignIns,
} from './internal/application/gateway/gateway.ts';
import { openBook } from './internal/application/store.ts';
import { Vault as Secrets } from './internal/application/vault.ts';
import {
    field as noField,
    keychain as noKeychain,
    presence as noPresence,
    signIns as noSignIns,
} from './internal/infrastructure/absent/absent.ts';
import { File, service } from './internal/infrastructure/keychain/keychain.ts';
import { sheetOf } from './internal/infrastructure/presence/presence.ts';

// value: the doors of the vault to this Mac, as whoever composes it hands them: the keychain that keeps each value,
// the field a value is typed in, this Mac's own sign-in to each service, and the sheet that asks its owner.
export type {
    Answer,
    Clock,
    Field,
    Keychain,
    Presence,
    SignIns,
} from './internal/application/gateway/gateway.ts';

export { githubSignIn, hidden } from './internal/infrastructure/entry/entry.ts';
export type { FieldDoor, Handoff } from './internal/infrastructure/entry/entry.ts';

export { absent, accepted, declined } from './internal/application/gateway/gateway.ts';

// value: the store of the book, which the engine hands the memory with every store a brick declares.
export { store } from './internal/application/store.ts';

// value: an id change carries only legacy grants, never approval for a particular creation.
export { carried } from './internal/application/carried.ts';

// value: what a machine deleted takes of the book: every grant it held.
export { unnamed } from './internal/application/carried.ts';

// value: the keychain of this Mac in the file at path, a whole path, reached through the door's keychain acts it is
// handed, which reach the program's items alone and never draw a prompt: the login keychain the engine opens, or a
// keychain a proof made for itself.
export function keychainFile(door: KeychainDoor, path: string): Keychain {
    return new File(door, path);
}

export function keychainProtected(
    door: KeychainDoor,
    support: () => unknown,
    contains: (item: string) => unknown,
): Keychain {
    return new File(door, `protected:${service}`, { support, contains });
}

// value: the sheet of this Mac that asks its owner, Touch ID or the account's password, run through the programs it
// is handed.
export function sheet(programs: Runner): Presence {
    return sheetOf(programs);
}

// value: what the engine hands the vault: the shelf of its memory, its clock, the names of the machines of this Mac,
// and the doors to this Mac; a door left out is the one of a Mac that reaches none.
export type { Access, Start, Target } from './internal/application/access.ts';

export type Given = {
    readonly access?: Access;
    readonly denied?: ((context: Context, machine: string) => Promise<boolean>) | undefined;
    readonly clock: Clock;
    readonly field?: Field;
    readonly keychain?: Keychain;
    readonly machines?: (context: Context) => Promise<readonly string[]>;
    readonly presence?: Presence;
    readonly shelf: Shelf;
    readonly signIns?: SignIns;
};

// value: the vault as the engine holds it: its calls, the delivery of a secret to a machine of this Mac, which the
// part that starts a machine asks, the forgetting of every item it keeps in the keychain, which the uninstall asks,
// with how many went, and the grants of a machine deleted taken out of the book, which the delete asks, with how many
// rows went.
export type Vault = {
    readonly calls: readonly Handler[];
    readonly start: (context: Context, request: Start) => Promise<void>;
    readonly deliver: (context: Context, machine: string, name: string) => Promise<Value>;
    readonly forget: (context: Context) => Promise<number>;
    readonly unnamed: (context: Context, creation: string) => Promise<number>;
};

// invariant: the vault is composed whole with no door to this Mac: it then keeps no value, asks nobody, and gives no
// secret to any machine.
export function compose(given: Given): Vault {
    const vault = new Secrets({
        access: given.access,
        book: openBook(given.shelf),
        clock: given.clock,
        field: given.field ?? noField,
        keychain: given.keychain ?? noKeychain,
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
            ),
        ],
        start: async (context, request) => {
            await vault.start(context, request);
        },
        deliver: async (context, machine, name) => await vault.deliver(context, machine, name),
        forget: async (context) => await vault.forget(context),
        unnamed: async (context, creation) => await vault.unnamed(context, creation),
    };
}
