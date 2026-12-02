import type { Ground, Opened } from './contract.ts';
import { Keychain } from './keychain.adapter.ts';

// invariant: the fake keychain's own items are the program's; another service's lie apart, laid and read by the proof.
export async function fakeKeychain(): Promise<Opened> {
    const keychain = new Keychain();
    const ground: Ground = {
        holds: async (service, item) => await Promise.resolve(keychain.others.get(service)?.get(item)),
        lay: async (service, item, value) => {
            const items = keychain.others.get(service) ?? new Map<string, Uint8Array>();
            items.set(item, value);
            keychain.others.set(service, items);
            await Promise.resolve();
        },
        lock: async () => {
            keychain.locked = true;
            await Promise.resolve();
        },
        unlock: async () => {
            keychain.locked = false;
            await Promise.resolve();
        },
    };
    return await Promise.resolve([keychain, ground]);
}
