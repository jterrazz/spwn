import {
    diffieHellman,
    generateKeyPairSync,
    getCiphers,
    getHashes,
    sign,
    verify,
} from 'node:crypto';
import {
    SUPPORTED_CIPHER,
    SUPPORTED_KEX,
    SUPPORTED_MAC,
    SUPPORTED_SERVER_HOST_KEY,
} from 'ssh2/lib/protocol/constants.js';
import { bindingAvailable } from 'ssh2/lib/protocol/crypto.js';

import { check, messageOf } from './checks.ts';
import type { Check } from './checks.ts';

// value: the lists the Go link set (`core/engine/link/internal/infrastructure/door/key.go:23-33`, `guest.go:18`, under
// `__legacy__/go` at the tag `legacy-go`), word for word.
const goLink = {
    cipher: ['chacha20-poly1305@openssh.com', 'aes256-gcm@openssh.com', 'aes128-gcm@openssh.com'],
    deviceKey: ['ecdsa-sha2-nistp256'],
    guestHostKey: ['ssh-ed25519'],
    hmac: ['hmac-sha2-256-etm@openssh.com', 'hmac-sha2-512-etm@openssh.com'],
    kex: ['mlkem768x25519-sha256', 'curve25519-sha256'],
} as const;

// value: the two names of the Go link's lists that ssh2 does not have on Bun, which are findings and not faults:
// `chacha20-poly1305@openssh.com`, which ssh2 drops since Bun's `node:crypto` has no `chacha20` cipher, and
// `mlkem768x25519-sha256`, which ssh2 has no exchange for. The run is green while they are still missing, and red the
// day one is not, since the record that rests on it is then to be read again.
const lacking = new Set(['cipher chacha20-poly1305@openssh.com', 'kex mlkem768x25519-sha256']);

const attempt = (name: string, run: () => boolean): Check => {
    try {
        return check(name, run(), 'ran');
    } catch (error) {
        return check(name, false, messageOf(error));
    }
};

const supported: Record<string, readonly string[]> = {
    cipher: SUPPORTED_CIPHER,
    deviceKey: SUPPORTED_SERVER_HOST_KEY,
    guestHostKey: SUPPORTED_SERVER_HOST_KEY,
    hmac: SUPPORTED_MAC,
    kex: SUPPORTED_KEX,
};

const listed = (): Check[] =>
    Object.entries(goLink).flatMap(([kind, names]) =>
        names.map((name) => {
            const has = supported[kind]?.includes(name) === true;
            const absent = lacking.has(`${kind} ${name}`);
            return check(
                absent
                    ? `ssh2 on Bun lacks ${kind} ${name}, a finding`
                    : `ssh2 on Bun has ${kind} ${name}`,
                has !== absent,
                `offered by ssh2: ${String(has)}`,
            );
        }),
    );

const message = Buffer.from('m');

const signs = (kind: 'ec' | 'ed25519'): boolean => {
    const pair =
        kind === 'ec'
            ? generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
            : generateKeyPairSync('ed25519');
    const hash = kind === 'ec' ? 'sha256' : null;
    const signature = sign(hash, message, pair.privateKey);
    return verify(hash, message, pair.publicKey, signature);
};

const agrees = (): boolean => {
    const a = generateKeyPairSync('x25519');
    const b = generateKeyPairSync('x25519');
    const shared = diffieHellman({ privateKey: a.privateKey, publicKey: b.publicKey });
    return shared.length === 32;
};

const makesMlKem = (): boolean => {
    const made: unknown = Reflect.apply(generateKeyPairSync, undefined, ['ml-kem-768']);
    return made !== undefined;
};

// value: what ssh2 offers on the runtime it runs on, after it filtered its lists on that runtime's `node:crypto`,
// set beside each algorithm of the Go link; and what `node:crypto` itself has under each, among it the ML-KEM-768 the
// post-quantum exchange the link loses would be written on.
export const capabilities = (): Check[] => {
    const ciphers = getCiphers();
    const hashes = getHashes();
    return [
        check(
            'ssh2 runs its JavaScript path: its native binding is not loaded',
            !bindingAvailable,
            `bindingAvailable ${String(bindingAvailable)}`,
        ),
        ...listed(),
        attempt('node:crypto x25519 agrees on 32 bytes', agrees),
        attempt('node:crypto P-256 signs and verifies, DER', () => signs('ec')),
        attempt('node:crypto ed25519 signs and verifies', () => signs('ed25519')),
        attempt('node:crypto makes an ML-KEM-768 key pair', makesMlKem),
        check(
            'node:crypto has no chacha20 cipher, a finding',
            !ciphers.includes('chacha20'),
            `chacha20 ${String(ciphers.includes('chacha20'))}`,
        ),
        check(
            'node:crypto has aes-256-gcm and aes-128-gcm',
            ciphers.includes('aes-256-gcm') && ciphers.includes('aes-128-gcm'),
            'ciphers listed',
        ),
        check(
            'node:crypto has sha256 and sha512',
            hashes.includes('sha256') && hashes.includes('sha512'),
            'hashes listed',
        ),
    ];
};
