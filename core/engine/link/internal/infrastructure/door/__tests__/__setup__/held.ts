import { generateKeyPairSync, sign } from 'node:crypto';
import type { KeyObject } from 'node:crypto';
import { connect, createServer } from 'node:net';
import type { Socket } from 'node:net';

import type { Context } from '../../../../../../../kernel/confirmation/context.ts';
import type { Row } from '../../../../../../device/contract/device.ts';
import type { Key } from '../../key.ts';
import { fingerprintOf, lineOf, marshal } from '../../ssh.ts';

// value: how a key of the proof answers when it is asked to sign: it signs, never answers, refuses, throws before it
// answers, or answers bytes that are no signature.
export type Mode = 'garbage' | 'hangs' | 'rejects' | 'signs' | 'throws';

function pointOf(key: KeyObject): Buffer {
    const jwk = key.export({ format: 'jwk' });
    return Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x ?? '', 'base64url'), Buffer.from(jwk.y ?? '', 'base64url')]);
}

// value: a device key of the proof, held in the memory of the process: the key the door signs with, its public line,
// its fingerprint, and how many signatures it gave; `asked` answers once it is next asked to sign, and `release`
// answers every signature it holds back.
export class Held {
    mode: Mode = 'signs';
    signed = 0;
    readonly blob: Buffer;
    readonly fingerprint: string;
    readonly key: Key;
    readonly line: string;
    readonly #asked: (() => void)[] = [];
    readonly #held: (() => void)[] = [];
    readonly #private: KeyObject;

    constructor() {
        this.#private = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
        this.blob = marshal('ecdsa-sha2-nistp256', 'nistp256', pointOf(this.#private));
        this.line = lineOf(this.blob);
        this.fingerprint = fingerprintOf(this.blob);
        this.key = {
            own: async (_context: Context): Promise<string> => await Promise.resolve(this.line),
            sign: (_context: Context, message: Uint8Array): Promise<readonly [string, Uint8Array]> => this.#sign(message),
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

    #sign(message: Uint8Array): Promise<readonly [string, Uint8Array]> {
        for (const one of this.#asked.splice(0)) {
            one();
        }
        const signature = (): readonly [string, Uint8Array] => {
            this.signed += 1;
            return [this.line, sign('sha256', message, { dsaEncoding: 'der', key: this.#private })];
        };
        switch (this.mode) {
            case 'throws': {
                throw new Error('the enclave broke while it signed');
            }
            case 'rejects': {
                return Promise.reject(new Error('the enclave broke while it signed'));
            }
            case 'garbage': {
                return Promise.resolve([this.line, Buffer.from('no signature')]);
            }
            case 'hangs': {
                return new Promise((resolve) => {
                    this.#held.push(() => {
                        resolve(signature());
                    });
                });
            }
            case 'signs': {
                return Promise.resolve(signature());
            }
        }
    }
}

// value: a row of the book, for a device of the name given.
export function row(name: string): Row {
    return { channels: [], fingerprint: '', name, paired: '' };
}

// value: the book of a door that trusts the keys given and no other.
export function book(...trusted: readonly Held[]): (context: Context, line: string) => Promise<Row> {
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
    await new Promise<void>((resolve) => {
        server.close(() => {
            resolve();
        });
    });
    return [near, far];
}

// value: the turns of the loop the proof lets pass, so what was queued runs, with no clock waited on.
export async function turns(count: number): Promise<void> {
    for (let turn = 0; turn < count; turn += 1) {
        await new Promise<void>((resolve) => {
            setImmediate(resolve);
        });
    }
}
