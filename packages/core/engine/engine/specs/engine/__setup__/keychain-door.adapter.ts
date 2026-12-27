import type { Kept, KeychainDoor } from '../../../../system/contract/local.ts';

const notFound = { status: -25_300 } as const;
const authFailed = { status: -25_293 } as const;
const invalidOwner = { status: -25_244 } as const;

// value: the door's keychain acts on one file, held in the memory of the process; locked, a read and a keep answer
// errSecAuthFailed; foreign, made by another build of Spwn, a read and a keep answer errSecInvalidOwnerEdit. A read hands a copy, as the addon does, for the asker to overwrite.
export class Keychain implements KeychainDoor {
    readonly items = new Map<string, Uint8Array>();
    foreign = false;
    locked = false;

    async add(path: string, item: string, value: Uint8Array): Promise<Kept<undefined>> {
        return this.items.has(item) ? { status: -25_299 } : await this.keep(path, item, value);
    }

    async delete(_path: string, item: string): Promise<Kept<undefined>> {
        this.items.delete(item);
        return await Promise.resolve({ value: undefined });
    }

    async forget(_path: string): Promise<Kept<number>> {
        const held = this.items.size;
        this.items.clear();
        return await Promise.resolve({ value: held });
    }

    async holds(_path: string, item: string): Promise<Kept<undefined>> {
        if (this.locked) {
            return await Promise.resolve(authFailed);
        }
        return await Promise.resolve(this.items.has(item) ? { value: undefined } : notFound);
    }

    async keep(_path: string, item: string, value: Uint8Array): Promise<Kept<undefined>> {
        if (this.foreign) {
            return await Promise.resolve(invalidOwner);
        }
        if (this.locked) {
            return await Promise.resolve(authFailed);
        }
        this.items.set(item, Uint8Array.from(value));
        return await Promise.resolve({ value: undefined });
    }

    async read(_path: string, item: string): Promise<Kept<Uint8Array>> {
        const value = this.items.get(item);
        if (this.foreign) {
            return await Promise.resolve(invalidOwner);
        }
        if (this.locked) {
            return await Promise.resolve(authFailed);
        }
        return await Promise.resolve(
            value === undefined ? notFound : { value: Uint8Array.from(value) },
        );
    }
}
