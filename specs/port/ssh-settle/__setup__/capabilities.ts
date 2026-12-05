import {
    diffieHellman,
    generateKeyPairSync,
    getCiphers,
    getHashes,
    sign,
    verify,
} from 'node:crypto';
import {
    curve25519Supported,
    eddsaSupported,
    SUPPORTED_CIPHER,
    SUPPORTED_KEX,
    SUPPORTED_MAC,
    SUPPORTED_SERVER_HOST_KEY,
} from 'ssh2/lib/protocol/constants.js';
import { bindingAvailable } from 'ssh2/lib/protocol/crypto.js';

import { goLink } from './link.ts';

const tried = (name: string, run: () => string): string => {
    try {
        return `${name}: ${run()}`;
    } catch (error) {
        return `${name}: NO (${(error as Error).message.slice(0, 90)})`;
    }
};

// value: what ssh2 offers on the runtime it runs on, after it filtered its lists on that runtime's `node:crypto`,
// set beside each algorithm of the Go link; and what `node:crypto` itself has under each.
export const capabilities = (): string[] => {
    const supported: Record<string, readonly string[]> = {
        cipher: SUPPORTED_CIPHER,
        deviceKey: SUPPORTED_SERVER_HOST_KEY,
        guestHostKey: SUPPORTED_SERVER_HOST_KEY,
        hmac: SUPPORTED_MAC,
        kex: SUPPORTED_KEX,
    };
    const lines = [
        `runtime: bun ${process.versions.bun ?? 'none'} (${process.platform}-${process.arch}), node ${process.versions.node}`,
        `ssh2 native binding (sshcrypto.node) loaded: ${String(bindingAvailable)}`,
        `ssh2 eddsaSupported: ${String(eddsaSupported)}, curve25519Supported: ${String(curve25519Supported)}`,
    ];
    for (const [kind, names] of Object.entries(goLink)) {
        for (const name of names) {
            lines.push(
                `| ${kind} | ${name} | ${supported[kind]?.includes(name) === true ? 'ssh2 has it' : 'ssh2 has NOT'} |`,
            );
        }
    }
    lines.push(
        tried('node:crypto x25519', () => {
            const a = generateKeyPairSync('x25519');
            const b = generateKeyPairSync('x25519');
            return `${diffieHellman({ privateKey: a.privateKey, publicKey: b.publicKey }).length} bytes shared`;
        }),
        tried('node:crypto P-256 sign and verify, DER', () => {
            const { privateKey, publicKey } = generateKeyPairSync('ec', {
                namedCurve: 'prime256v1',
            });
            const signature = sign('sha256', Buffer.from('m'), privateKey);
            return String(verify('sha256', Buffer.from('m'), publicKey, signature));
        }),
        tried('node:crypto ed25519 sign and verify', () => {
            const { privateKey, publicKey } = generateKeyPairSync('ed25519');
            return String(
                verify(null, Buffer.from('m'), publicKey, sign(null, Buffer.from('m'), privateKey)),
            );
        }),
        tried('node:crypto ml-kem-768 key pair', () =>
            String(Boolean(generateKeyPairSync('ml-kem-768' as 'x25519'))),
        ),
        `node:crypto ciphers chacha20 ${String(getCiphers().includes('chacha20'))}, aes-256-gcm ${String(getCiphers().includes('aes-256-gcm'))}, aes-128-gcm ${String(getCiphers().includes('aes-128-gcm'))}`,
        `node:crypto hashes sha256 ${String(getHashes().includes('sha256'))}, sha512 ${String(getHashes().includes('sha512'))}`,
    );
    return lines;
};
