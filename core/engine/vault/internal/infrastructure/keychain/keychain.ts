import { keychain as programService } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { kept } from '../../../../../kernel/secret/screen.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type { Kept, KeychainDoor } from '../../../../system/contract/local.ts';
import { keychainLocked, keychainUntrusted } from '../../../contract/modes.ts';
import type { Keychain } from '../../application/gateway/gateway.ts';
import { unchained } from './screened.ts';

// value: the service every item of the program is kept under, and no other: the door's own, which it matches whole.
export const service = programService;

// value: the statuses of the Security framework the keychain reads by name: no item answers, no keychain is at the
// path, and a keychain that would have to ask a person, locked, which the door answers with the framework's user
// interaction off (errSecAuthFailed), or with it on (errSecInteractionNotAllowed); and an item of an unlocked keychain
// that does not trust this program, which the door answers as errSecNoAccessForItem to a read, and macOS as
// errSecInvalidOwnerEdit to a delete by any program but the one at the path of its keeper.
const notFound = -25_300;
const noKeychain = -25_294;
const locked: ReadonlySet<number> = new Set([-25_293, -25_308]);
const untrusted: ReadonlySet<number> = new Set([-25_243, -25_244]);

// value: the letters of an item's name.
const itemName = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;

type Protection = {
    readonly support: () => unknown;
    readonly contains: (item: string) => unknown;
};

export class File implements Keychain {
    readonly #door: KeychainDoor;
    readonly #path: string;
    readonly #protection: Protection | undefined;

    constructor(door: KeychainDoor, path: string, protection?: Protection) {
        this.#protection = protection;
        this.#door = door;
        this.#path = path;
    }

    readonly requiresTarget = true;

    available(): boolean {
        try {
            return this.#protection === undefined || this.#protection.support() === 1;
        } catch {
            return false;
        }
    }

    async has(_context: Context, item: string): Promise<boolean> {
        this.#sound(item);
        if (this.#protection !== undefined) {
            const status = this.#protection.contains(item);
            if (status === notFound || status === 1) {
                return status === 1;
            }
            throw this.#refused('check', item, {
                status: typeof status === 'number' ? status : noKeychain,
            });
        }
        const told = await this.#asked(async (door) => await door.read(this.#path, item));
        if ('status' in told && told.status === notFound) {
            return false;
        }
        const bytes = this.#answered('check', item, told);
        bytes.fill(0);
        if (bytes.length === 0) {
            throw new Error('an empty item cannot be granted');
        }
        return true;
    }

    // invariant: a refusal of the door is said by its act, the item and the framework's status alone: nothing the
    // keychain holds is ever said. A keychain that would ask a person fails closed as locked, and a path at which no
    // keychain stands as no keychain, never as one that holds nothing.
    #refused(act: string, item: string, told: { readonly status: number }): Error {
        if (locked.has(told.status)) {
            return keychainLocked.of(this.#path);
        }
        if (untrusted.has(told.status) || told.status === -34_018) {
            return keychainUntrusted.of(`${item} in ${this.#path}`);
        }
        if (told.status === noKeychain) {
            return new Error(`no keychain is at ${this.#path} (status ${String(told.status)})`);
        }
        return new Error(`the keychain refused to ${act} ${item} (status ${String(told.status)})`);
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

    // invariant: the file path checks trust before replacing an item. Protected keeps are create-only.
    async keep(_context: Context, item: string, value: Value): Promise<void> {
        this.#sound(item);
        const plain = value.reveal() ?? new Uint8Array();
        if (plain.length === 0) {
            throw new Error('the keychain keeps no blank value');
        }
        try {
            if (this.#protection === undefined) {
                const held = await this.#asked(
                    async (door) => await door.read(this.#path, item),
                    plain,
                );
                if ('value' in held) {
                    held.value.fill(0);
                } else if (held.status !== notFound) {
                    throw this.#refused('keep', item, held);
                }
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
        try {
            return hold(item, Uint8Array.from(plain));
        } finally {
            plain.fill(0);
        }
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

    // invariant: a whole path or an explicitly supported protected store is required before any item operation.
    #sound(item: string): void {
        if (!this.available()) {
            throw keychainUntrusted.of(item);
        }
        if (
            this.#protection === undefined &&
            (!this.#path.startsWith('/') || /[\n\r\0]/u.test(this.#path))
        ) {
            throw new Error('the keychain is no whole path');
        }
        if (!itemName.test(item)) {
            throw new Error(`the item ${JSON.stringify(kept(item))} is no name of the keychain`);
        }
    }
}
