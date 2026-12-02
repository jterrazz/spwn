import { createHash, createPublicKey, timingSafeEqual, verify } from 'node:crypto';

import type { Crypto } from '../../domain/key.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

function unpadded(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('base64url');
}

// invariant: the one door of the brick to a cipher, `node:crypto`, which judges public keys and digests alone: it
// holds no private key and makes none. A point is handed to it only once the domain read it whole and on P-256, and a
// signature that does not parse proves nothing rather than failing.
export const crypto: Crypto = {
    decode: (bytes) => decoder.decode(bytes),
    digest: (data) => Uint8Array.from(createHash('sha256').update(data).digest()),
    encode: (text) => encoder.encode(text),
    equal: (a, b) => a.length === b.length && timingSafeEqual(a, b),
    verifies(point, signed, signature) {
        try {
            const key = createPublicKey({
                format: 'jwk',
                key: {
                    crv: 'P-256',
                    kty: 'EC',
                    x: unpadded(point.subarray(1, 33)),
                    y: unpadded(point.subarray(33, 65)),
                },
            });
            return verify('sha256', signed, { dsaEncoding: 'der', key }, signature);
        } catch {
            return false;
        }
    },
};
