import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { noKey } from '../../../contract/modes.ts';
import { absent } from '../../application/gateway/gateway.ts';
import type {
    Anchor as AnchorDoor,
    Answer,
    Key as KeyDoor,
    Presence as PresenceDoor,
} from '../../application/gateway/gateway.ts';
import type { Head } from '../../domain/book.ts';

// value: this Mac as a build that reaches no Secure Enclave, no login keychain and no sheet to ask its owner sees it:
// it holds no device key, so it seals nothing, keeps no head, and lets no device in. It reads no file, opens no
// socket, and never reaches the owner's own keys or his agent. The real adapters are the acceptance cases of
// `specs/acceptance/device/`, each waiting in `specs/acceptance/pending.txt`.
export const key: KeyDoor = {
    kept: async (_context: Context): Promise<string | undefined> =>
        await Promise.reject(noKey.of('this Mac')),
    make: async (_context: Context): Promise<boolean> => await Promise.reject(noKey.of('this Mac')),
    public: async (_context: Context): Promise<string> =>
        await Promise.reject(noKey.of('this Mac')),
    sign: async (_context: Context, _message: Uint8Array): Promise<Uint8Array> =>
        await Promise.reject(noKey.of('this Mac')),
};

export const presence: PresenceDoor = {
    ask: async (_context: Context, _reason: string): Promise<Answer> =>
        await Promise.resolve(absent),
};

const never: Head = { digest: '', generation: 0n };

export const anchor: AnchorDoor = {
    read: async (_context: Context): Promise<readonly [Head, boolean]> =>
        await Promise.resolve([never, false]),
    write: async (_context: Context, _head: Head): Promise<void> => {
        await Promise.reject(noKey.of('the keychain'));
    },
};
