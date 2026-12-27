import { connect } from 'node:net';
import type { Duplex } from 'node:stream';

import { guest as reached } from '../../../../packages/core/engine/link/internal/infrastructure/door/guest.ts';
import type { Ran } from '../../../../packages/core/engine/link/internal/infrastructure/door/ran.ts';
import { background } from '../../../../packages/core/kernel/confirmation/context.ts';
import { asynchronous } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';

export interface Command {
    readonly cut?: AbortSignal | undefined;
    readonly input: AsyncIterable<Uint8Array> | Uint8Array;
    readonly most: number;
    readonly words: readonly string[];
}

export interface Shell {
    readonly close: () => void;
    readonly run: (command: Command) => Promise<Ran>;
}

const never = new AbortController().signal;

// invariant: a guest is dialed by the link's own guest dial (`packages/core/engine/link`), with a device key that signs by a
// Promise, under the host key pinned for it: an ed25519 key with the print pinned, or the handshake is refused before
// this Mac's key signs.
export const guest = async (
    target: { host: string; port: number } | { sock: Duplex },
    key: DeviceKey,
    user: string,
    fingerprint: string,
): Promise<Shell> => {
    const stream = 'sock' in target ? target.sock : connect(target.port, target.host);
    const shell = await reached(background(), stream, asynchronous(key), { fingerprint, user });
    return {
        close: () => {
            shell.close();
        },
        run: async (command) =>
            await shell.run(
                { signal: command.cut ?? never, values: new Map() },
                command.words,
                command.input,
                command.most,
            ),
    };
};
