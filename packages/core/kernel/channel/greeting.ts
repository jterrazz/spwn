import { marshal } from '../call/json.ts';
import { base64, rawOf, strict, within } from './link.ts';
import { bytes, kept, text } from './strict.ts';

// value: the hello a dialer says, the public line of the key it says it with, and that key's signature of the
// challenge and the hello together.
export class Greeting {
    readonly hello: string;
    readonly key: string;
    readonly proof: Uint8Array;

    constructor(greeting: {
        readonly hello: string;
        readonly key: string;
        readonly proof: Uint8Array;
    }) {
        this.hello = greeting.hello;
        this.key = greeting.key;
        this.proof = greeting.proof;
    }

    written(): string {
        return marshal({ hello: rawOf(this.hello), key: this.key, proof: base64(this.proof) });
    }
}

// invariant: a greeting is read strictly, and holds a hello, a key and a proof, none empty; the hello itself is read
// by `readHello`, its format first.
export function readGreeting(written: string): Greeting {
    const fields = strict(written, ['hello', 'key', 'proof'], 'greeting');
    const read = within(
        'greeting',
        () =>
            new Greeting({
                hello: kept(fields.get('hello')),
                key: text(fields.get('key'), 'key'),
                proof: bytes(fields.get('proof'), 'proof'),
            }),
    );
    if (read.hello === '' || read.key === '' || read.proof.length === 0) {
        throw new Error('its greeting holds a hello, a key and a proof, and one is empty');
    }
    return read;
}
