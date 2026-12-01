import { createPrivateKey, generateKeyPairSync, type KeyObject, sign } from 'node:crypto';

import { blobOf, fingerprintOf, lineOf, marshal, mpint, Reader, typeOf } from './wire.ts';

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
    return Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x ?? '', 'base64url'), Buffer.from(jwk.y ?? '', 'base64url')]);
};

export const deviceKey = (pem?: string): DeviceKey => {
    const privateKey =
        pem === undefined ? generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey : createPrivateKey(pem);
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

const integer = (der: Buffer, at: number): { end: number; value: Buffer } => {
    const size = der[at + 1] ?? 0;
    return { end: at + 2 + size, value: der.subarray(at + 2, at + 2 + size) };
};

// value: an ASN.1 ECDSA signature as ssh words one: the format, then r and s as two `mpint`s.
export const sshSignature = (der: Buffer): Buffer => {
    const r = integer(der, 2);
    const s = integer(der, r.end);
    return marshal('ecdsa-sha2-nistp256', Buffer.concat([mpint(r.value), mpint(s.value)]));
};

export const isP256Line = (line: string): boolean => typeOf(blobOf(line)) === 'ecdsa-sha2-nistp256';

export const signatureFormat = (signature: Buffer): string => new Reader(signature).text()?.toString() ?? '';
