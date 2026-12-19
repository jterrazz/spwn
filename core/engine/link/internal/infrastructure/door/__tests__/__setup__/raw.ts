import { generateKeyPairSync, randomBytes } from 'node:crypto';
import type { Socket } from 'node:net';

import { text, uint32 } from '../../ssh.ts';

// value: the ssh messages a client of the proof writes by hand before any key is set, so it can say what no library
// says: a key exchange packet while the door's host key signs.
export const kexInitType = 20;
export const newKeysType = 21;
export const ecdhInitType = 30;
export const ecdhReplyType = 31;

// value: one packet before NEWKEYS, unencrypted (RFC 4253 section 6): its length, its padding's, the payload, and
// padding to a block of eight.
function packet(payload: Buffer): Buffer {
    let padding = 8 - ((5 + payload.length) % 8);
    if (padding < 4) {
        padding += 8;
    }
    return Buffer.concat([
        uint32(1 + payload.length + padding),
        Buffer.from([padding]),
        payload,
        Buffer.alloc(padding),
    ]);
}

export function kexInit(): Buffer {
    return Buffer.concat([
        Buffer.from([kexInitType]),
        randomBytes(16),
        text('curve25519-sha256,kex-strict-c-v00@openssh.com'),
        text('ecdsa-sha2-nistp256'),
        text('aes128-gcm@openssh.com'),
        text('aes128-gcm@openssh.com'),
        text('hmac-sha2-256-etm@openssh.com'),
        text('hmac-sha2-256-etm@openssh.com'),
        text('none'),
        text('none'),
        text(''),
        text(''),
        Buffer.from([0]),
        uint32(0),
    ]);
}

export function ecdhInit(): Buffer {
    const jwk = generateKeyPairSync('x25519').publicKey.export({ format: 'jwk' });
    return Buffer.concat([
        Buffer.from([ecdhInitType]),
        text(Buffer.from(jwk.x ?? '', 'base64url')),
    ]);
}

export const newKeys = (): Buffer => Buffer.from([newKeysType]);

// value: a client of the proof on one connection: what it writes, and the types of the packets the door wrote back.
export class Raw {
    readonly closed: Promise<void>;
    #ended = false;
    readonly #received: Buffer[] = [];
    readonly #socket: Socket;
    readonly #waiting: (() => void)[] = [];

    constructor(socket: Socket) {
        this.#socket = socket;
        socket.on('data', (chunk: Buffer) => {
            this.#received.push(chunk);
            this.#wake();
        });
        socket.on('error', () => undefined);
        this.closed = new Promise((resolve) => {
            socket.on('close', () => {
                this.#ended = true;
                this.#wake();
                resolve();
            });
        });
        socket.write('SSH-2.0-proof\r\n');
    }

    send(payload: Buffer): void {
        this.#socket.write(packet(payload));
    }

    // value: answers once the door wrote a whole packet of the type given, or once the connection closed without one.
    async wrote(type: number): Promise<void> {
        while (!this.#ended && !this.types().includes(type)) {
            await new Promise<void>((resolve) => {
                this.#waiting.push(resolve);
            });
        }
    }

    #wake(): void {
        for (const one of this.#waiting.splice(0)) {
            one();
        }
    }

    // value: the types of the whole packets the door wrote, after its protocol line.
    types(): readonly number[] {
        const all = Buffer.concat(this.#received);
        let at = all.indexOf('\r\n') + 2;
        const found: number[] = [];
        while (at > 1 && at + 5 <= all.length) {
            const length = all.readUInt32BE(at);
            if (at + 4 + length > all.length) {
                break;
            }
            found.push(all[at + 5] ?? -1);
            at += 4 + length;
        }
        return found;
    }

    end(): void {
        this.#socket.destroy();
    }
}
