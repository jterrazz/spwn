import { Keychain } from '../../../../engine/engine/__tests__/engine/keychain-door.adapter.ts';
import { keychainFile } from '../../../../engine/vault/composition.ts';
import { hold } from '../../../../kernel/secret/value.ts';
import type { Fleet, Options } from '../../__setup__/machines.ts';

// value: a Mac whose owner types a value made up here, and accepts what it is asked.
export function owner(): NonNullable<Options['world']> {
    return {
        field: {
            available: async () => await Promise.resolve(true),
            typed: async () =>
                await Promise.resolve(hold('token', new TextEncoder().encode('made-up-value'))),
        },
        keychain: keychainFile(new Keychain(), '/proof/login.keychain-db'),
        presence: { ask: async () => await Promise.resolve('accepted' as const) },
    };
}

// value: the secret of that owner given to a machine, lab when none is named.
export async function granted(on: Fleet, name = 'lab'): Promise<void> {
    await on.run('vault', 'add', 'token');
    await on.run('vault', 'grant', 'token', '--to', name);
}
