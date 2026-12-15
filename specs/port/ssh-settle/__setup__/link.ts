import { utils } from 'ssh2';
import type { Algorithms, ParsedKey } from 'ssh2';

import { algorithms } from '../../../../core/engine/link/internal/infrastructure/door/key.ts';
import type { DeviceKey } from './enclave.ts';

// value: the lists the Go link set (`core/engine/link/internal/infrastructure/door/key.go:23-33`, `guest.go:18`, under
// `__legacy__/go` at the tag `legacy-go`), word for word.
export const goLink = {
    cipher: ['chacha20-poly1305@openssh.com', 'aes256-gcm@openssh.com', 'aes128-gcm@openssh.com'],
    deviceKey: ['ecdsa-sha2-nistp256'],
    guestHostKey: ['ssh-ed25519'],
    hmac: ['hmac-sha2-256-etm@openssh.com', 'hmac-sha2-512-etm@openssh.com'],
    kex: ['mlkem768x25519-sha256', 'curve25519-sha256'],
} as const;

// value: the lists the peers of a proof speak, which are the ones the link's own door and dial speak.
export const linkAlgorithms = (serverHostKey: readonly string[]): Algorithms =>
    algorithms(serverHostKey);

export const version = 'spwn';
export const channelType = 'link@spwn';
export const unknownChannelType = 3;

export const parsed = (line: string): ParsedKey => {
    const key = utils.parseKey(line);
    if (key instanceof Error || Array.isArray(key)) {
        throw new TypeError(`no public key in ${line}`);
    }
    return key;
};

// invariant: ssh2's server signs the key exchange with a host key it holds, synchronously for a peer of a proof; the
// host key handed is the public key with its signature replaced by the device key's, and a placeholder where ssh2 asks
// for a private key it never reads.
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
