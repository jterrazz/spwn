import { createHash } from 'node:crypto';

import type { Entry } from '../../../../contract/device.ts';
import type { Crypto } from '../../key.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

// value: a cipher that counts each comparison it is asked, and answers by the bytes alone.
export class Counting {
    compared = 0;

    readonly cipher: Crypto = {
        decode: (bytes) => decoder.decode(bytes),
        digest: (data) => Uint8Array.from(createHash('sha256').update(data).digest()),
        encode: (text) => encoder.encode(text),
        equal: (a, b) => {
            this.compared += 1;
            return decoder.decode(a) === decoder.decode(b);
        },
        verifies: () => true,
    };
}

// value: an entry of a book, named, its fingerprint the name's, its seal any bytes the cipher takes for a signature.
export function entry(name: string): Entry {
    return { added: '', channels: [], fingerprint: `SHA256:${name}`, name, seal: 'AAAA' };
}
