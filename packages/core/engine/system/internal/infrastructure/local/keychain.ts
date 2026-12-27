import type { Kept, KeychainDoor } from '../../../contract/kernel.ts';

// value: the keychain's verbs of the addon, as it answers them: a value, or the framework's status below zero.
export type KeychainVerbs = {
    readonly keychainAdd: (path: string, item: string, value: Uint8Array) => unknown;
    readonly keychainDelete: (path: string, item: string) => unknown;
    readonly keychainFind: (path: string, item: string) => unknown;
    readonly keychainForget: (path: string) => unknown;
    readonly keychainHolds: (path: string, item: string) => unknown;
    readonly keychainKeep: (path: string, item: string, value: Uint8Array) => unknown;
};

// value: the keychain's acts of the door loaded, each answering at once.
export type KeychainActs = {
    readonly add: (path: string, item: string, value: Uint8Array) => Kept<undefined>;
    readonly delete: (path: string, item: string) => Kept<undefined>;
    readonly forget: (path: string) => Kept<number>;
    readonly holds: (path: string, item: string) => Kept<undefined>;
    readonly keep: (path: string, item: string, value: Uint8Array) => Kept<undefined>;
    readonly read: (path: string, item: string) => Kept<Uint8Array>;
};

// value: errSecDecode, what a keychain act answers that the door did not answer as one.
const undecoded = -26_275;

// invariant: what no keychain act is known to answer is a refusal too, and never a value.
function statused(told: unknown): { readonly status: number } {
    return {
        status: typeof told === 'number' && Number.isInteger(told) && told < 0 ? told : undecoded,
    };
}

function acted(told: unknown): Kept<undefined> {
    return told === 0 ? { value: undefined } : statused(told);
}

function found(told: unknown): Kept<Uint8Array> {
    return told instanceof Uint8Array ? { value: told } : statused(told);
}

function counted(told: unknown): Kept<number> {
    return typeof told === 'number' && Number.isInteger(told) && told >= 0
        ? { value: told }
        : statused(told);
}

// value: the keychain's acts handed as promises, each run at once.
export function promisedKeychain(acts: KeychainActs): KeychainDoor {
    return {
        add: async (path, item, value) => await Promise.resolve(acts.add(path, item, value)),
        delete: async (path, item) => await Promise.resolve(acts.delete(path, item)),
        forget: async (path) => await Promise.resolve(acts.forget(path)),
        holds: async (path, item) => await Promise.resolve(acts.holds(path, item)),
        keep: async (path, item, value) => await Promise.resolve(acts.keep(path, item, value)),
        read: async (path, item) => await Promise.resolve(acts.read(path, item)),
    };
}

export function keychainOf(native: KeychainVerbs): KeychainActs {
    return {
        add: (path, item, value) => acted(native.keychainAdd(path, item, value)),
        delete: (path, item) => acted(native.keychainDelete(path, item)),
        forget: (path) => counted(native.keychainForget(path)),
        holds: (path, item) => acted(native.keychainHolds(path, item)),
        keep: (path, item, value) => acted(native.keychainKeep(path, item, value)),
        read: (path, item) => found(native.keychainFind(path, item)),
    };
}
