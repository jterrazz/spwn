import { generateKeyPairSync, sign } from 'node:crypto';
import type { KeyObject } from 'node:crypto';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { noKey } from '../../../contract/modes.ts';
import { line } from './lines.ts';

// value: a device key held in the memory of the process, in place of a Secure Enclave: its public line, and a
// signature of what it is handed. It is made the first time its line is asked, as an enclave's, and `made` says so. Taken is false for a Mac with no enclave, and breaks makes each signature throw, as
// an enclave whose driver fails.
export class Key {
    made = false;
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

    async kept(_context: Context): Promise<string | undefined> {
        if (!this.taken) {
            throw noKey.of('this Mac');
        }
        return await Promise.resolve(this.made ? line(this.#public) : undefined);
    }

    async make(context: Context): Promise<boolean> {
        const first = !this.made;
        await this.public(context);
        return first;
    }

    async public(_context: Context): Promise<string> {
        if (!this.taken) {
            throw noKey.of('this Mac');
        }
        this.made = true;
        return await Promise.resolve(line(this.#public));
    }

    // value: the private half as a proof looks for it in what the brick answers: its scalar, in the base64 of a JWK and
    // value: in plain base64, and the body of its PKCS #8 file.
    secrets(): readonly string[] {
        const { d } = this.#private.export({ format: 'jwk' });
        const scalar = d ?? '';
        const pem = this.#private.export({ format: 'pem', type: 'pkcs8' });
        const body = pem.split('\n').filter((one) => one !== '' && !one.startsWith('-----'));
        return [
            scalar,
            Buffer.from(scalar, 'base64url').toString('base64').replace(/[=]+$/u, ''),
            ...body,
        ];
    }

    async sign(_context: Context, message: Uint8Array): Promise<Uint8Array> {
        if (!this.taken || !this.made) {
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
