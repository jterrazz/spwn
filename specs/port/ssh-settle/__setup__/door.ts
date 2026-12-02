import type { Duplex } from 'node:stream';

import { answer as answered } from '../../../../core/engine/link/internal/infrastructure/door/door.ts';
import {
    askChallenge,
    askGreet,
    askSend,
} from '../../../../core/engine/link/internal/infrastructure/door/wire.ts';
import { background } from '../../../../core/kernel/confirmation/context.ts';
import { asynchronous } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import type { Reply } from './link.ts';

export interface DoorTerms {
    readonly key: DeviceKey;
    readonly recognize: (line: string) => boolean;
    readonly serve: (line: string, op: number, body: Buffer) => Reply | undefined;
}

let strict = 0;

// value: the connections this process's door has seen negotiate the strict key exchange.
export const strictKex = (): number => strict;

const served = async (
    terms: DoorTerms,
    op: number,
    line: string,
    body: Uint8Array,
): Promise<Uint8Array> => {
    await Promise.resolve();
    const reply = terms.serve(line, op, Buffer.from(body));
    if (reply?.refused !== undefined && reply.refused !== '') {
        throw new Error(reply.refused);
    }
    return reply?.body ?? new Uint8Array();
};

// invariant: one connection is answered by the link's own door (`core/engine/link`), with a device key that signs by a
// Promise, a book that trusts what `recognize` says and a link that serves what `serve` says; what ends the
// connection is its verdict, never an error of the run.
export const answer = async (terms: DoorTerms, socket: Duplex): Promise<string> => {
    try {
        await answered(
            {
                challenge: async (_context, line) =>
                    await served(terms, askChallenge, line, new Uint8Array()),
                debug: (line) => {
                    strict += line.includes('strict KEX mode enabled') ? 1 : 0;
                },
                greet: async (_context, line, body) => await served(terms, askGreet, line, body),
                key: asynchronous(terms.key),
                recognize: async (_context, line) => {
                    await Promise.resolve();
                    if (!terms.recognize(line)) {
                        throw new Error('a key the book never paired');
                    }
                    return { channels: [], fingerprint: '', name: 'studio', paired: '' };
                },
                serve: async (_context, line, body) => await served(terms, askSend, line, body),
            },
            background(),
            socket,
        );
        return 'closed';
    } catch (error) {
        return `error: ${error instanceof Error ? error.message : String(error)}`;
    }
};
