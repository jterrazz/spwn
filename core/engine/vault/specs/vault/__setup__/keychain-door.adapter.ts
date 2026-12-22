import type { Kept, KeychainDoor } from '../../../../system/contract/local.ts';

// value: one act the door was asked: its name, the keychain's path, the item, and the value as it was handed.
export type Act = {
    readonly act: 'add' | 'delete' | 'forget' | 'holds' | 'keep' | 'read';
    readonly item?: string;
    readonly path: string;
    readonly value?: Uint8Array;
};

// value: the statuses of the Security framework a proof makes the door answer: no item, an item
// already there, a value read back unlike the one handed, or not read back at all, no keychain at the path, a
// keychain locked with the user interaction off and on, a read of an item that trusts another program, and a delete
// of an item whose owner is another program.
export const notFound = -25_300;
export const duplicateItem = -25_299;
export const unlike = -26_275;
export const unread = -25_316;
export const noKeychain = -25_294;
export const authFailed = -25_293;
export const interactionNotAllowed = -25_308;
export const noAccessForItem = -25_243;
export const invalidOwnerEdit = -25_244;

// value: the door's keychain acts as a fake: the items of spwn's service in one keychain, by their account, each act
// said, and the status `refuses` names for an act answered instead of acting.
export class Keys implements KeychainDoor {
    readonly asked: Act[] = [];
    readonly items = new Map<string, Uint8Array>();
    refuses: Partial<Record<Act['act'], number>> = {};

    #refused(act: Act): undefined | { readonly status: number } {
        this.asked.push(act);
        const status = this.refuses[act.act];
        return status === undefined ? undefined : { status };
    }

    async add(path: string, item: string, value: Uint8Array): Promise<Kept<undefined>> {
        const refused = this.#refused({ act: 'add', item, path, value });
        if (refused !== undefined) {
            return await Promise.resolve(refused);
        }
        if (this.items.has(item)) {
            return await Promise.resolve({ status: duplicateItem });
        }
        this.items.set(item, Uint8Array.from(value));
        return await Promise.resolve({ value: undefined });
    }

    async delete(path: string, item: string): Promise<Kept<undefined>> {
        const refused = this.#refused({ act: 'delete', item, path });
        if (refused !== undefined) {
            return await Promise.resolve(refused);
        }
        return await Promise.resolve(
            this.items.delete(item) ? { value: undefined } : { status: notFound },
        );
    }

    async forget(path: string): Promise<Kept<number>> {
        const refused = this.#refused({ act: 'forget', path });
        const count = this.items.size;
        if (refused === undefined) {
            this.items.clear();
        }
        return await Promise.resolve(refused ?? { value: count });
    }

    async holds(path: string, item: string): Promise<Kept<undefined>> {
        return await Promise.resolve(
            this.#refused({ act: 'holds', item, path }) ??
                (this.items.has(item) ? { value: undefined } : { status: notFound }),
        );
    }

    async keep(path: string, item: string, value: Uint8Array): Promise<Kept<undefined>> {
        const refused = this.#refused({ act: 'keep', item, path, value: Uint8Array.from(value) });
        if (refused === undefined) {
            this.items.set(item, Uint8Array.from(value));
        }
        return await Promise.resolve(refused ?? { value: undefined });
    }

    async read(path: string, item: string): Promise<Kept<Uint8Array>> {
        const kept = this.items.get(item);
        return await Promise.resolve(
            this.#refused({ act: 'read', item, path }) ??
                (kept === undefined ? { status: notFound } : { value: Uint8Array.from(kept) }),
        );
    }
}
