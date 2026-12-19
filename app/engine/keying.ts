import type { Kept, KeychainDoor, Local } from '@spwn/core/engine/system/contract';

// value: what the keychain needs of the system the engine opens: its opening for a folder of state in a home, and of
// what it opens, the door's keychain acts alone.
export type Opens = {
    readonly opened: (
        state: string,
        home: string,
    ) => Promise<{ readonly local: Pick<Local, 'keychain'> } | { readonly refused: string }>;
};

// invariant: the keychain's acts are the door's, reached through the system the engine opens at its start, opened for
// its folder of state when an act is first asked, and once: every act after goes through the same door. A system that
// refuses to open fails that act with its sentence, and the next act asks it again. No program is run.
export function keychainOf(system: Opens, state: string, home: string): KeychainDoor {
    let door: Promise<KeychainDoor> | undefined;
    const opened = async (): Promise<KeychainDoor> => {
        const told = await system.opened(state, home);
        if ('refused' in told) {
            door = undefined;
            throw new Error(told.refused);
        }
        return told.local.keychain;
    };
    const through = async <Value>(act: (keychain: KeychainDoor) => Promise<Kept<Value>>) => {
        door ??= opened();
        return await act(await door);
    };
    return {
        delete: async (path, item) => await through(async (keys) => await keys.delete(path, item)),
        forget: async (path) => await through(async (keys) => await keys.forget(path)),
        keep: async (path, item, value) =>
            await through(async (keys) => await keys.keep(path, item, value)),
        read: async (path, item) => await through(async (keys) => await keys.read(path, item)),
    };
}
