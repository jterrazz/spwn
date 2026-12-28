import { generateKeyPairSync, sign } from 'node:crypto';
import type { KeyObject } from 'node:crypto';
import { connect, createServer } from 'node:net';
import type { Socket } from 'node:net';
import { Duplex } from 'node:stream';

import type { Context } from '../../../../../../../kernel/confirmation/context.ts';
import type { Row } from '../../../../../../device/contract/device.ts';
import type { Key } from '../../key.ts';
import { fingerprintOf, lineOf, marshal } from '../../ssh.ts';

// value: how a key of the proof answers when it is asked to sign: it signs, never answers, refuses, throws before it
// answers, or answers bytes that are no signature.
export type Mode = 'garbage' | 'hangs' | 'rejects' | 'signs' | 'throws';

function pointOf(key: KeyObject): Buffer {
    const jwk = key.export({ format: 'jwk' });
    return Buffer.concat([
        Buffer.from([4]),
        Buffer.from(jwk.x ?? '', 'base64url'),
        Buffer.from(jwk.y ?? '', 'base64url'),
    ]);
}

// value: a device key of the proof, held in the memory of the process: the key the door signs with, its public line,
// its fingerprint, and how many signatures it gave; `asked` answers once it is next asked to sign, and `release`
// answers every signature it holds back.
export class Held {
    mode: Mode = 'signs';
    signed = 0;
    readonly blob: Buffer;
    readonly fingerprint: string;
    readonly line: string;
    readonly #asked: (() => void)[] = [];
    readonly #held: (() => void)[] = [];
    readonly #private: KeyObject;

    constructor() {
        this.#private = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
        this.blob = marshal('ecdsa-sha2-nistp256', 'nistp256', pointOf(this.#private));
        this.line = lineOf(this.blob);
        this.fingerprint = fingerprintOf(this.blob);
    }

    // value: the key as a door or a dialer reads it, each time it reads it: one that throws before it answers, in the
    // mode that says so, and one that answers by a Promise otherwise.
    get key(): Key {
        return {
            own: async (_context: Context): Promise<string> => await Promise.resolve(this.line),
            sign:
                this.mode === 'throws'
                    ? broken
                    : async (_context, message) => await this.#sign(message),
        };
    }

    async asked(): Promise<void> {
        await new Promise<void>((resolve) => {
            this.#asked.push(resolve);
        });
    }

    release(): void {
        for (const one of this.#held.splice(0)) {
            one();
        }
    }

    async #sign(message: Uint8Array): Promise<readonly [string, Uint8Array]> {
        for (const one of this.#asked.splice(0)) {
            one();
        }
        const signature = (): readonly [string, Uint8Array] => {
            this.signed += 1;
            return [this.line, sign('sha256', message, { dsaEncoding: 'der', key: this.#private })];
        };
        if (this.mode === 'rejects') {
            throw new Error('the enclave broke while it signed');
        }
        if (this.mode === 'garbage') {
            return [this.line, Buffer.from('no signature')];
        }
        if (this.mode === 'hangs') {
            return await new Promise((resolve) => {
                this.#held.push(() => {
                    resolve(signature());
                });
            });
        }
        return signature();
    }
}

// value: a signer that throws where it should answer, before any Promise is made.
function broken(): never {
    throw new Error('the enclave broke while it signed');
}

// value: a new key exchange asked of a client's own protocol, since ssh2 1.17.0's client offers no call that asks one.
export function rekey(client: unknown): void {
    const protocol: unknown =
        typeof client === 'object' && client !== null
            ? Reflect.get(client, '_protocol')
            : undefined;
    if (
        typeof protocol !== 'object' ||
        protocol === null ||
        !('rekey' in protocol) ||
        typeof protocol.rekey !== 'function'
    ) {
        throw new TypeError('the client holds no protocol that rekeys');
    }
    Reflect.apply(protocol.rekey, protocol, []);
}

// value: what a promise ended with: none when it was kept, its reason when it was not.
export async function outcome(promise: Promise<unknown>): Promise<unknown> {
    try {
        await promise;
        return undefined;
    } catch (error) {
        return error;
    }
}

// value: the words of a promise's refusal, `kept` when it was kept.
export async function refusal(promise: Promise<unknown>): Promise<string> {
    const ended = await outcome(promise);
    if (ended === undefined) {
        return 'kept';
    }
    return ended instanceof Error ? ended.message : 'refused with no error';
}

// value: a row of the book, for a device of the name given.
export function row(name: string): Row {
    return { channels: [], fingerprint: '', name, paired: '' };
}

// value: the book of a door that trusts the keys given and no other.
export function book(
    ...trusted: readonly Held[]
): (context: Context, line: string) => Promise<Row> {
    return async (_context, line) => {
        if (!trusted.some((one) => one.line === line)) {
            throw new Error('a key the book never paired');
        }
        return await Promise.resolve(row('studio'));
    };
}

// value: one connection on this host's loopback, as its two ends: the dialer's, then the door's.
export async function pair(): Promise<readonly [near: Socket, far: Socket]> {
    const server = createServer();
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    const accepted = new Promise<Socket>((resolve) => {
        server.once('connection', resolve);
    });
    const near = connect(port, '127.0.0.1');
    const far = await accepted;
    server.close();
    return [near, far];
}

// value: the strict key exchange's marker as a client sends it in its KEXINIT, and the same bytes of another name.
const marker = Buffer.from('kex-strict-c-v00@openssh.com');
const other = Buffer.from('kex-strict-x-v00@openssh.com');

// value: a connection whose client does not ask for the strict key exchange: ssh2's client always does, so the one
// marker it writes in its KEXINIT, plain text before any key is agreed, is renamed to the same length of another word,
// which the door cannot read as the marker.
export function withoutStrict(socket: Socket): Duplex {
    const proxy = new Duplex({
        destroy(error, done) {
            socket.destroy(error ?? undefined);
            done(error);
        },
        final(done) {
            socket.end(done);
        },
        read() {
            socket.resume();
        },
        write(chunk: Buffer, _encoding, done) {
            const written = Buffer.from(chunk);
            const at = written.indexOf(marker);
            if (at !== -1) {
                other.copy(written, at);
            }
            socket.write(written, done);
        },
    });
    socket.on('data', (chunk: Buffer) => {
        if (!proxy.push(chunk)) {
            socket.pause();
        }
    });
    socket.on('end', () => {
        proxy.push(null);
    });
    socket.on('close', () => {
        proxy.destroy();
    });
    return proxy;
}

// value: a host key of a guest, as its lockdown prints it: its blob, its line as a record pins it, and its signature.
export function hostKey(): { blob: Buffer; line: string; sign: (data: Uint8Array) => Buffer } {
    const made = generateKeyPairSync('ed25519');
    const blob = marshal(
        'ssh-ed25519',
        Buffer.from(made.publicKey.export({ format: 'jwk' }).x ?? '', 'base64url'),
    );
    return {
        blob,
        line: lineOf(blob),
        sign: (data) => marshal('ssh-ed25519', sign(null, data, made.privateKey)),
    };
}

// value: the turns of the loop the proof lets pass, so what was queued runs, with no clock waited on.
export async function turns(count: number): Promise<void> {
    for (let turn = 0; turn < count; turn += 1) {
        await new Promise<void>((resolve) => {
            setImmediate(resolve);
        });
    }
}
