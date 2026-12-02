import { generateKeyPairSync, sign } from 'node:crypto';
import type { KeyObject } from 'node:crypto';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { noKey } from '../../../contract/modes.ts';
import { line } from './lines.ts';

// value: a device key held in the memory of the process, in place of a Secure Enclave: its public line, and a
// signature of what it is handed. Taken is false for a Mac with no enclave, and breaks makes each signature throw, as
// an enclave whose driver fails.
export class Key {
    taken = true;
    signed = 0;
    breaks = false;
    readonly #private: KeyObject;
    readonly #public: KeyObject;

    constructor() {
        const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
        this.#private = pair.privateKey;
        this.#public = pair.publicKey;
    }

    async public(_context: Context): Promise<string> {
        if (!this.taken) {
            throw noKey.of('this Mac');
        }
        return await Promise.resolve(line(this.#public));
    }

    async sign(_context: Context, message: Uint8Array): Promise<Uint8Array> {
        if (!this.taken) {
            throw noKey.of('this Mac');
        }
        if (this.breaks) {
            throw new Error('the enclave broke while it signed');
        }
        this.signed += 1;
        return await Promise.resolve(
            Uint8Array.from(sign('sha256', message, { dsaEncoding: 'der', key: this.#private })),
        );
    }
}
