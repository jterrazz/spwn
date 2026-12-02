import { createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import type { Socket } from 'node:net';

import {
    bufferOf,
    lineOf,
    marshal,
    Reader,
    text,
    uint32,
} from '../../../internal/infrastructure/door/ssh.ts';

// value: a client of an ssh agent, as OpenSSH asks one (draft-miller-ssh-agent): each request written whole, each
// reply read whole, in order.
export class AgentClient {
    #held = Buffer.alloc(0);
    readonly #replies: ((reply: Buffer) => void)[] = [];
    readonly #socket: Socket;

    constructor(socket: Socket) {
        this.#socket = socket;
        socket.on('data', (chunk: unknown) => {
            this.#held = Buffer.concat([this.#held, bufferOf(chunk)]);
            while (this.#held.length >= 4 && this.#held.length >= 4 + this.#held.readUInt32BE(0)) {
                const size = this.#held.readUInt32BE(0);
                this.#replies.shift()?.(this.#held.subarray(4, 4 + size));
                this.#held = this.#held.subarray(4 + size);
            }
        });
    }

    async request(...parts: readonly Uint8Array[]): Promise<Buffer> {
        const reply = new Promise<Buffer>((resolve) => {
            this.#replies.push(resolve);
        });
        this.#socket.write(text(Buffer.concat(parts)));
        return await reply;
    }

    async list(): Promise<readonly { blob: Buffer; comment: string }[]> {
        const read = new Reader(await this.request(Buffer.from([11])));
        if (read.byte() !== 12) {
            return [];
        }
        const count = read.uint32() ?? 0;
        return Array.from({ length: count }, () => ({
            blob: read.text() ?? Buffer.alloc(0),
            comment: read.text()?.toString() ?? '',
        }));
    }

    async sign(blob: Uint8Array, data: Uint8Array): Promise<Buffer | undefined> {
        const read = new Reader(
            await this.request(Buffer.from([13]), text(blob), text(data), uint32(0)),
        );
        return read.byte() === 14 ? read.text() : undefined;
    }

    async extension(kind: string, contents: Uint8Array): Promise<boolean> {
        return await this.succeeds(Buffer.from([27]), text(kind), contents);
    }

    async succeeds(...parts: readonly Uint8Array[]): Promise<boolean> {
        const reply = await this.request(...parts);
        return reply[0] === 6;
    }
}

// value: a host key of a guest, as its lockdown prints it: its blob, its line as a record pins it, and its signature.
export function hostKey(): { blob: Buffer; line: string; sign: (data: Uint8Array) => Buffer } {
    const pair = generateKeyPairSync('ed25519');
    const blob = marshal(
        'ssh-ed25519',
        Buffer.from(pair.publicKey.export({ format: 'jwk' }).x ?? '', 'base64url'),
    );
    return {
        blob,
        line: lineOf(blob),
        sign: (data) => marshal('ssh-ed25519', sign(null, data, pair.privateKey)),
    };
}

// value: OpenSSH's binding: host key, session id, the host key's signature over it, and whether it is forwarded.
export function binding(
    host: ReturnType<typeof hostKey>,
    session: Buffer,
    forwarded: boolean,
    signed = session,
): Buffer {
    return Buffer.concat([
        marshal(host.blob, session, host.sign(signed)),
        Buffer.from([forwarded ? 1 : 0]),
    ]);
}

// value: the RFC 4252 publickey login of a key, for a session, as a client asks an agent to sign it, and the login
// OpenSSH 8.9 and later asks once the server offers it, bound to the host key named.
export function login(session: Buffer, blob: Buffer): Buffer {
    return Buffer.concat([
        text(session),
        Buffer.from([50]),
        marshal('admin', 'ssh-connection', 'publickey'),
        Buffer.from([1]),
        marshal('ecdsa-sha2-nistp256', blob),
    ]);
}

export function hostbound(session: Buffer, blob: Buffer, host: Buffer): Buffer {
    return Buffer.concat([
        text(session),
        Buffer.from([50]),
        marshal('admin', 'ssh-connection', 'publickey-hostbound-v00@openssh.com'),
        Buffer.from([1]),
        marshal('ecdsa-sha2-nistp256', blob, host),
    ]);
}

function fixed(mpint: Buffer): Buffer {
    const trimmed = mpint.subarray(Math.max(0, mpint.length - 32));
    return Buffer.concat([Buffer.alloc(32 - trimmed.length), trimmed]);
}

// value: whether an ssh signature verifies under a P-256 key's blob.
export function verifies(blob: Buffer, data: Buffer, signature: Buffer): boolean {
    const key = new Reader(blob);
    key.text();
    key.text();
    const point = key.text() ?? Buffer.alloc(0);
    const outer = new Reader(signature);
    outer.text();
    const inner = new Reader(outer.text() ?? Buffer.alloc(0));
    const r = inner.text() ?? Buffer.alloc(0);
    const s = inner.text() ?? Buffer.alloc(0);
    const publicKey = createPublicKey({
        format: 'jwk',
        key: {
            crv: 'P-256',
            kty: 'EC',
            x: point.subarray(1, 33).toString('base64url'),
            y: point.subarray(33, 65).toString('base64url'),
        },
    });
    return verify(
        'sha256',
        data,
        { dsaEncoding: 'ieee-p1363', key: publicKey },
        Buffer.concat([fixed(r), fixed(s)]),
    );
}
