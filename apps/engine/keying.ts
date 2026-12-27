import { fieldOf, loginOf } from '@spwn/core/engine/engine';
import type { FieldDoor, Kept, KeychainDoor, Local } from '@spwn/core/engine/system/contract';

// value: what the vault needs of the system the engine opens: its opening for a folder of state in a home, and of what
// it opens, the door's keychain acts and its hidden field alone.
type Doors = Pick<Local, 'field' | 'keychain'>;

export type Opens = {
    readonly opened: (
        state: string,
        home: string,
    ) => Promise<{ readonly local: Doors } | { readonly refused: string }>;
};

// invariant: the keychain's acts and the hidden field are the door's, reached through the system the engine opens at
// its start, opened for its folder of state when one is first asked, and once: every act after goes through the same
// door. A system that refuses to open fails that act with its sentence, and the next act asks it again. No program is
// run. `field` is the vault's hidden field and `login` its keychain in a file, both over that door; `keys`, the acts
// of the keychain as the devices ask them.
export function vaultDoorsOf(
    system: Opens,
    state: string,
    home: string,
): {
    readonly field: ReturnType<typeof fieldOf>;
    readonly keys: KeychainDoor;
    readonly login: ReturnType<typeof loginOf>;
} {
    let standing: Promise<Doors> | undefined;
    const opened = async (): Promise<Doors> => {
        const told = await system.opened(state, home);
        if ('refused' in told) {
            standing = undefined;
            throw new Error(told.refused);
        }
        return told.local;
    };
    const through = async <Value>(act: (keychain: KeychainDoor) => Promise<Kept<Value>>) => {
        standing ??= opened();
        const { keychain } = await standing;
        return await act(keychain);
    };
    const shown = async (): Promise<FieldDoor> => {
        standing ??= opened();
        const { field } = await standing;
        return field;
    };
    const keys: KeychainDoor = {
        add: async (path, item, value) =>
            await through(async (door) => await door.add(path, item, value)),
        delete: async (path, item) => await through(async (door) => await door.delete(path, item)),
        forget: async (path) => await through(async (door) => await door.forget(path)),
        holds: async (path, item) => await through(async (door) => await door.holds(path, item)),
        keep: async (path, item, value) =>
            await through(async (door) => await door.keep(path, item, value)),
        read: async (path, item) => await through(async (door) => await door.read(path, item)),
    };
    const field = fieldOf({
        available: async () => {
            const door = await shown();
            return await door.available();
        },
        typed: async (reason) => {
            const door = await shown();
            return await door.typed(reason);
        },
    });
    return { field, keys, login: loginOf(keys) };
}
