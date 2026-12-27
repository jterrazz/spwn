import { Effect } from '@spwn/core/plugin';
import { Block } from '@spwn/core/plugin/block';

// value: the kinds of public key the sign-in server reads, as the first word of a line of `authorized_keys`.
const kinds = new Set([
    'ssh-ed25519',
    'ssh-rsa',
    'ecdsa-sha2-nistp256',
    'ecdsa-sha2-nistp384',
    'ecdsa-sha2-nistp521',
    'sk-ssh-ed25519@openssh.com',
    'sk-ecdsa-sha2-nistp256@openssh.com',
]);

// value: the bytes before the name of the kind in the body of a key: the length of that name, on four bytes.
const lengthBytes = 4;

// value: the alphabet of a body written in base64 with its padding, as `ssh-keygen` writes it.
const base64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;

// invariant: the value is one public key and only it: its kind, its body, and a comment of one word or none. Options
// in front of a key, a second key, a private key and anything not one line are refused, so the block holds the key it
// was given and nothing that widens what it may do. The block lands in `.ssh/authorized_keys` of the home, a file the
// core makes closed to every other user.
export function effect(): Effect {
    return new Effect({
        blocks: (value) => [
            new Block({
                comment: '#',
                file: '.ssh/authorized_keys',
                lines: [publicKey(value)],
                mode: 0o600,
            }),
        ],
        name: 'authorized-key',
        summary: 'The one public key that may sign in to the machine over ssh.',
    });
}

function publicKey(value: string): string {
    if (value.includes('PRIVATE KEY')) {
        throw new Error('it is a private key, and only a public key is ever written');
    }
    if (/[\n\r]/u.test(value)) {
        throw new Error('it is more than one line: one public key, as `ssh-keygen` writes it');
    }
    const words = value.split(/\s+/u).filter((word) => word !== '');
    const [kind, body] = words;
    if (kind === undefined || body === undefined || words.length > 3) {
        throw new Error('it is no public key: a kind, a body and at most a comment');
    }
    if (!kinds.has(kind)) {
        throw new Error(
            'its first word is no kind of key the sign-in server reads: options in front of a key are never written',
        );
    }
    if (!names(body, kind)) {
        throw new Error('its body is not a key of the kind it names');
    }
    return words.join(' ');
}

function names(body: string, kind: string): boolean {
    if (!base64.test(body)) {
        return false;
    }
    const bytes = Buffer.from(body, 'base64');
    return (
        bytes.length >= lengthBytes + kind.length &&
        bytes.subarray(lengthBytes, lengthBytes + kind.length).toString('latin1') === kind
    );
}
