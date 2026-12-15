import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import type { KeyObject } from 'node:crypto';

import type { Key } from '../../../../core/engine/link/internal/infrastructure/door/key.ts';
import { fingerprintOf, lineOf, marshal, mpint } from './wire.ts';

// value: a device key of the harness, made for the run and held in its memory, signing as an enclave does: the
// SHA-256 of the message, in ASN.1; `signed` counts each signature, as the Go story's enclave does.
export interface DeviceKey {
    readonly blob: Buffer;
    readonly fingerprint: string;
    readonly line: string;
    readonly sign: (message: Buffer) => Buffer;
    readonly signed: () => number;
}

const pointOf = (key: KeyObject): Buffer => {
    const jwk = key.export({ format: 'jwk' });
    return Buffer.concat([
        Buffer.from([4]),
        Buffer.from(jwk.x ?? '', 'base64url'),
        Buffer.from(jwk.y ?? '', 'base64url'),
    ]);
};

export const deviceKey = (pem?: string): DeviceKey => {
    const privateKey =
        pem === undefined
            ? generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey
            : createPrivateKey(pem);
    const blob = marshal('ecdsa-sha2-nistp256', 'nistp256', pointOf(privateKey));
    let count = 0;
    return {
        blob,
        fingerprint: fingerprintOf(blob),
        line: lineOf(blob),
        sign: (message) => {
            count += 1;
            return sign('sha256', message, { dsaEncoding: 'der', key: privateKey });
        },
        signed: () => count,
    };
};

const later = async (): Promise<void> => {
    await new Promise<void>((resolve) => {
        setTimeout(resolve, 5);
    });
};

// value: the device key as the link's door and dial hold it: its line and its signature, each answered by a Promise
// that settles a few milliseconds later, as an enclave does, so no signature of a proof is synchronous.
export const asynchronous = (key: DeviceKey): Key => ({
    own: async () => {
        await later();
        return key.line;
    },
    sign: async (_context, message) => {
        await later();
        return [key.line, key.sign(Buffer.from(message))];
    },
});

const integer = (der: Buffer, at: number): { end: number; value: Buffer } => {
    const size = der[at + 1] ?? 0;
    return { end: at + 2 + size, value: der.subarray(at + 2, at + 2 + size) };
};

// value: the blob of an ASN.1 ECDSA signature as ssh words it: r and s as two `mpint`s.
export const ecdsaBlob = (der: Buffer): Buffer => {
    const r = integer(der, 2);
    const s = integer(der, r.end);
    return Buffer.concat([mpint(r.value), mpint(s.value)]);
};
