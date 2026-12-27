import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import { noField, noKeychain, noSignIn } from '../../../contract/modes.ts';
import { absent } from '../../application/gateway/gateway.ts';
import type {
    Added,
    Answer,
    Field as FieldDoor,
    Keychain as KeychainDoor,
    Presence as PresenceDoor,
    SignIns as SignInsDoor,
} from '../../application/gateway/gateway.ts';

// value: this Mac as a build that reaches no login keychain, shows no field and no sheet, and reads no sign-in sees
// it: it keeps no value, so it keeps no secret, and gives none. The real adapters are the acceptance cases of
// `specs/acceptance/vault/`, each waiting in `specs/acceptance/pending.txt`.
export const keychain: KeychainDoor = {
    add: async (_context: Context, _item: string, _value: Value): Promise<Added> =>
        await Promise.reject(noKeychain.of('this Mac')),
    available: () => false,
    drop: async (_context: Context, _item: string): Promise<void> => {
        await Promise.reject(noKeychain.of('this Mac'));
    },
    forget: async (_context: Context): Promise<number> =>
        await Promise.reject(noKeychain.of('this Mac')),
    keep: async (_context: Context, _item: string, _value: Value): Promise<void> => {
        await Promise.reject(noKeychain.of('this Mac'));
    },
    open: async (_context: Context, _item: string): Promise<Value> =>
        await Promise.reject(noKeychain.of('this Mac')),
};

export const field: FieldDoor = {
    available: async () => await Promise.resolve(false),
    typed: async (_context: Context, _reason: string): Promise<Value> =>
        await Promise.reject(noField.of('this Mac')),
};

export const signIns: SignInsDoor = {
    available: () => false,
    token: async (_context: Context, service: string): Promise<Value> =>
        await Promise.reject(noSignIn.of(service)),
};

export const presence: PresenceDoor = {
    ask: async (_context: Context, _reason: string): Promise<Answer> =>
        await Promise.resolve(absent),
};
