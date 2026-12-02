import type { Duplex } from 'node:stream';
import { BaseAgent, utils } from 'ssh2';
import type { Algorithms, ParsedKey } from 'ssh2';

import type { DeviceKey } from './enclave.ts';
import { bufferOf } from './wire.ts';

// value: the lists the Go link sets (`core/engine/link/internal/infrastructure/door/key.go:23-33`, `guest.go:18`),
// word for word.
export const goLink = {
    cipher: ['chacha20-poly1305@openssh.com', 'aes256-gcm@openssh.com', 'aes128-gcm@openssh.com'],
    deviceKey: ['ecdsa-sha2-nistp256'],
    guestHostKey: ['ssh-ed25519'],
    hmac: ['hmac-sha2-256-etm@openssh.com', 'hmac-sha2-512-etm@openssh.com'],
    kex: ['mlkem768x25519-sha256', 'curve25519-sha256'],
} as const;

// value: the Go lists as ssh2 holds them on Bun: every list set, none left for the library to fill, compression set
// to the `none` the Go link speaks alone; left out, the two ssh2 cannot speak there: `mlkem768x25519-sha256`, which
// ssh2 has not, and `chacha20-poly1305@openssh.com`, which ssh2 drops since Bun's `node:crypto` has no `chacha20`.
export const linkAlgorithms = (serverHostKey: readonly string[]): Algorithms => ({
    cipher: ['aes256-gcm@openssh.com', 'aes128-gcm@openssh.com'],
    compress: ['none'],
    hmac: [...goLink.hmac],
    kex: ['curve25519-sha256'],
    serverHostKey: [...serverHostKey],
});

export const handshake = 10_000;
export const tries = 2;
export const attempts = 128;
export const version = 'spwn';
export const channelType = 'link@spwn';
export const unknownChannelType = 3;
const frameLimit = 16 * 2 ** 20;

export const parsed = (line: string): ParsedKey => {
    const key = utils.parseKey(line);
    if (key instanceof Error || Array.isArray(key)) {
        throw new TypeError(`no public key in ${line}`);
    }
    return key;
};

// value: the device key as ssh2's client signs a login with it: an agent of one key, whose signature is the
// enclave's, asked through a callback, so a signer that answers later fits.
export class Enclave extends BaseAgent {
    readonly #key: DeviceKey;

    constructor(key: DeviceKey) {
        super();
        this.#key = key;
    }

    override getIdentities = (
        callback: (error: Error | null, keys?: ParsedKey[]) => void,
    ): void => {
        callback(null, [parsed(this.#key.line)]);
    };

    override sign = (
        _key: ParsedKey,
        data: Buffer,
        _options: { hash?: string },
        callback: (error: Error | null, signature?: Buffer) => void,
    ): void => {
        callback(null, this.#key.sign(data));
    };
}

// invariant: ssh2's server signs the key exchange with a host key it holds, synchronously
// (`lib/protocol/kex.js:731`); the door's key is the enclave's, so the host key handed is the public key with its
// signature replaced by the enclave's, and a placeholder where ssh2 asks for a private key it never reads.
export const hostKeyOf = (key: DeviceKey): ParsedKey =>
    Object.assign(parsed(key.line), {
        getPrivatePEM: () => 'held by the enclave',
        sign: (data: Buffer) => key.sign(data),
    });

export interface Reply {
    body?: Buffer | undefined;
    refused?: string | undefined;
}

export const written = (op: number, body: Buffer): Buffer => {
    const head = Buffer.alloc(5);
    head[0] = op;
    head.writeUInt32BE(body.length, 1);
    return Buffer.concat([head, body]);
};

export const replyBytes = (reply: Reply): Buffer => {
    const fields: string[] = [];
    if (reply.body !== undefined && reply.body.length > 0) {
        fields.push(`"body":${JSON.stringify(reply.body.toString('base64'))}`);
    }
    if (reply.refused !== undefined && reply.refused !== '') {
        fields.push(`"refused":${JSON.stringify(reply.refused)}`);
    }
    return written(0x72, Buffer.from(`{${fields.join(',')}}`));
};

export interface Frame {
    readonly body: Buffer;
    readonly op: number;
}

// value: the messages of one channel as the Go link frames them (`wire.go`): an op byte, four bytes of size, the
// body; a size past 16 MiB ends the channel.
export async function* frames(channel: Duplex): AsyncGenerator<Frame> {
    let held = Buffer.alloc(0);
    for await (const chunk of channel) {
        held = Buffer.concat([held, bufferOf(chunk)]);
        while (held.length >= 5) {
            const size = held.readUInt32BE(1);
            if (size > frameLimit) {
                return;
            }
            if (held.length < 5 + size) {
                break;
            }
            yield { body: held.subarray(5, 5 + size), op: held[0] ?? 0 };
            held = held.subarray(5 + size);
        }
    }
}
