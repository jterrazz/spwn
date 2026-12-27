import type { Duplex } from 'node:stream';

import {
    dial as dialed,
    opened,
} from '../../../../packages/core/engine/link/internal/infrastructure/door/dial.ts';
import {
    askChallenge,
    askGreet,
} from '../../../../packages/core/engine/link/internal/infrastructure/door/wire.ts';
import { background } from '../../../../packages/core/kernel/confirmation/context.ts';
import { reasonOf } from './checks.ts';
import { asynchronous } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import type { Reply } from './link.ts';

export interface Way {
    readonly ask: (op: number, body: Buffer) => Promise<Reply>;
    readonly close: () => void;
    readonly line: string;
    readonly open: (type: string) => Promise<'opened' | number>;
}

// invariant: a Mac is dialed by the link's own dial (`packages/core/engine/link`), with a device key that signs by a Promise:
// the host key must be a P-256 key with the fingerprint given or the handshake is refused before this Mac's key signs;
// the one channel `link@spwn` is opened, and an ask is answered by the far door's body or its refusal.
export const dial = async (sock: Duplex, key: DeviceKey, fingerprint: string): Promise<Way> => {
    const context = background();
    const way = await dialed(context, sock, asynchronous(key), fingerprint);
    return {
        ask: async (op, body) => {
            try {
                if (op === askChallenge) {
                    return { body: Buffer.from(await way.challenge(context)) };
                }
                if (op === askGreet) {
                    return { body: Buffer.from(await way.greet(context, body)) };
                }
                return { body: Buffer.from(await way.send(context, body)) };
            } catch (error) {
                return { refused: error instanceof Error ? error.message : String(error) };
            }
        },
        close: () => {
            way.close();
        },
        line: way.line,
        open: async (type) => {
            try {
                const other = await opened(way.conn, type);
                other.close();
                return 'opened';
            } catch (error) {
                return reasonOf(error);
            }
        },
    };
};
