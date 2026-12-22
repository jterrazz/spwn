import { keychain as programService } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { kept } from '../../../../../kernel/secret/screen.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type { Kept, KeychainDoor } from '../../../../system/contract/local.ts';
import { keychainLocked, keychainUntrusted } from '../../../contract/modes.ts';
import {
    different,
    StatusError,
    taken,
    unread,
    kept as whole,
} from '../../application/gateway/gateway.ts';
import type { Added, Keychain } from '../../application/gateway/gateway.ts';
import { unchained } from './screened.ts';

// value: the service every item of the program is kept under, and no other: the door's own, which it matches whole.
export const service = programService;

// value: the statuses of the Security framework the keychain reads by name: no item answers, no keychain is at the
// path, an item already stands under the name (errSecDuplicateItem), an item was added and not read back
// (errSecDataNotAvailable), what was read back is not what was handed (errSecDecode), and a keychain that would have to ask a person, locked, which the door answers with the framework's user
// interaction off (errSecAuthFailed), or with it on (errSecInteractionNotAllowed); and an item of an unlocked keychain
// that does not trust this program, which the door answers as errSecNoAccessForItem to a read, and macOS as
// errSecInvalidOwnerEdit to a delete by any program but the one at the path of its keeper.
const notFound = -25_300;
const noKeychain = -25_294;
const locked: ReadonlySet<number> = new Set([-25_293, -25_308]);
const untrusted: ReadonlySet<number> = new Set([-25_243, -25_244]);
const added: ReadonlyMap<number, Added> = new Map([
    [-25_299, taken],
    [-25_316, unread],
    [-26_275, different],
]);

// value: the letters of an item's name.
const itemName = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;

// value: the keychain of this Mac in one file, reached through the door's keychain acts alone, every item under the
// program's own service: no program is run, and no act draws a prompt.
export class File implements Keychain {
    readonly #door: KeychainDoor;
    readonly #path: string;

    constructor(door: KeychainDoor, path: string) {
        this.#door = door;
        this.#path = path;
    }

    // invariant: a refusal of the door is said by its act, the item and the framework's status alone: nothing the
    // keychain holds is ever said. A keychain that would ask a person fails closed as locked, and a path at which no
    // keychain stands as no keychain, never as one that holds nothing.
    #refused(act: string, item: string, told: { readonly status: number }): Error {
        if (locked.has(told.status)) {
            return keychainLocked.of(this.#path);
        }
        if (untrusted.has(told.status)) {
            return keychainUntrusted.of(`${item} in ${this.#path}`);
        }
        if (told.status === noKeychain) {
            return new StatusError(
                `no keychain is at ${this.#path} (status ${String(told.status)})`,
                told.status,
            );
        }
        return new StatusError(
            `the keychain refused to ${act} ${item} (status ${String(told.status)})`,
            told.status,
        );
    }

    #answered<Answered>(act: string, item: string, told: Kept<Answered>): Answered {
        if ('status' in told) {
            throw this.#refused(act, item, told);
        }
        return told.value;
    }

    // invariant: a door that fails rather than answers is said by its words, unchained and screened of the value it was
    // handed, whole or in pieces, so a failure that says it back still says no secret.
    async #asked<Answered>(
        act: (door: KeychainDoor) => Promise<Kept<Answered>>,
        plain: Uint8Array = new Uint8Array(),
    ): Promise<Kept<Answered>> {
        try {
            return await act(this.#door);
        } catch (error) {
            throw unchained(error, plain, '');
        }
    }

    // invariant: an item is looked for by an act of the door that answers a status alone, so no value is read to learn
    // that it is there. An item another build kept is there too: only opening it is refused.
    async has(_context: Context, item: string): Promise<boolean> {
        this.#sound(item);
        const told = await this.#asked(async (door) => await door.holds(this.#path, item));
        if ('status' in told && told.status === notFound) {
            return false;
        }
        this.#answered('check', item, told);
        return true;
    }

    // invariant: the door adds the item, reads it back and compares it itself, so no byte of the keychain comes back here;
    // the copy it is handed is overwritten once it answered.
    async add(_context: Context, item: string, value: Value): Promise<Added> {
        this.#sound(item);
        const plain = this.#plain(value);
        try {
            const told = await this.#asked(
                async (door) => await door.add(this.#path, item, plain),
                plain,
            );
            const came = 'status' in told ? added.get(told.status) : undefined;
            if (came !== undefined) {
                return came;
            }
            this.#answered('add', item, told);
            return whole;
        } finally {
            plain.fill(0);
        }
    }

    #plain(value: Value): Uint8Array {
        const plain = value.reveal() ?? new Uint8Array();
        if (plain.length === 0) {
            throw new Error('the keychain keeps no blank value');
        }
        return plain;
    }

    // invariant: macOS lets any program change the value of an item it may not read, so a keep first reads the item:
    // one that does not trust this program is refused as untrusted and left as it was, and the value read is
    // overwritten at once.
    async keep(_context: Context, item: string, value: Value): Promise<void> {
        this.#sound(item);
        const plain = this.#plain(value);
        try {
            const held = await this.#asked(
                async (door) => await door.read(this.#path, item),
                plain,
            );
            if ('value' in held) {
                held.value.fill(0);
            } else if (held.status !== notFound) {
                throw this.#refused('keep', item, held);
            }
            const told = await this.#asked(
                async (door) => await door.keep(this.#path, item, plain),
                plain,
            );
            this.#answered('keep', item, told);
        } finally {
            plain.fill(0);
        }
    }

    // invariant: an item that holds no bytes was not kept by the vault, which keeps no blank value, and is refused by its
    // name alone.
    async open(_context: Context, item: string): Promise<Value> {
        this.#sound(item);
        const told = await this.#asked(async (door) => await door.read(this.#path, item));
        if ('status' in told && told.status === notFound) {
            throw new Error(`the keychain holds no ${item}`);
        }
        const plain = this.#answered('open', item, told);
        if (plain.length === 0) {
            throw new Error(`the item ${item} of the keychain was not kept by the vault`);
        }
        const value = hold(item, plain);
        plain.fill(0);
        return value;
    }

    // invariant: an item already gone is dropped, from a keychain that is there: the door answers a path at which no
    // keychain stands by its own status, never by no item.
    async drop(_context: Context, item: string): Promise<void> {
        this.#sound(item);
        const told = await this.#asked(async (door) => await door.delete(this.#path, item));
        if ('status' in told && told.status === notFound) {
            return;
        }
        this.#answered('drop', item, told);
    }

    async forget(_context: Context): Promise<number> {
        this.#sound(service);
        const told = await this.#asked(async (door) => await door.forget(this.#path));
        return this.#answered('forget', service, told);
    }

    // invariant: the keychain is one file named by its whole path, and an item is one name, checked before the door is
    // asked.
    #sound(item: string): void {
        if (!this.#path.startsWith('/') || /[\n\r\0]/u.test(this.#path)) {
            throw new Error('the keychain is no whole path');
        }
        if (!itemName.test(item)) {
            throw new Error(`the item ${JSON.stringify(kept(item))} is no name of the keychain`);
        }
    }
}
