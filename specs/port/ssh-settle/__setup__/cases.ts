import type { Algorithms } from 'ssh2';

import { check } from './checks.ts';
import type { Check } from './checks.ts';
import type { Outcome } from './peers.ts';

// value: what a case is asked, and what it must give: one word of each end, never a line of prose compared.
export type Verdict = Record<string, boolean | number | string>;

export interface Ran {
    readonly actual: Verdict;
    readonly expected: Verdict;
    readonly name: string;
    readonly said: string;
}

export interface Run {
    readonly name: string;
    readonly run: () => Promise<Ran>;
}

export const checkOf = (ran: Ran): Check =>
    check(
        ran.name,
        JSON.stringify(ran.actual) === JSON.stringify(ran.expected),
        `expected ${JSON.stringify(ran.expected)}, saw ${JSON.stringify(ran.actual)}: ${ran.said}`,
    );

// value: one peer's offer, and what the TypeScript end of the link on ssh2 must make of it: the golden the table held
// for that end while the Go end was asked beside it (the Go oracle, deleted, at the tag `legacy-go`). Two places were
// findings against the Go end and stay as they were: `chacha20-poly1305@openssh.com` is not offered by ssh2 on Bun,
// so no peer made of ssh2 can ask for it, and `curve25519-sha256@libssh.org`, the older name of the exchange the link
// names, which x/crypto accepted beside it and the link this port ships refuses.
export interface Case {
    readonly name: string;
    readonly override: Partial<Algorithms>;
    readonly ts: Outcome;
}

const one = (ts: Outcome, name: string, override: Partial<Algorithms>): Case => ({
    name,
    override,
    ts,
});

export const algorithmCases: readonly Case[] = [
    one('unoffered', 'cipher chacha20-poly1305@openssh.com alone', {
        cipher: ['chacha20-poly1305@openssh.com'],
    }),
    one('proved', 'cipher aes256-gcm@openssh.com alone', { cipher: ['aes256-gcm@openssh.com'] }),
    one('proved', 'cipher aes128-gcm@openssh.com alone', { cipher: ['aes128-gcm@openssh.com'] }),
    one('proved', 'mac hmac-sha2-256-etm@openssh.com alone', {
        hmac: ['hmac-sha2-256-etm@openssh.com'],
    }),
    one('proved', 'mac hmac-sha2-512-etm@openssh.com alone', {
        hmac: ['hmac-sha2-512-etm@openssh.com'],
    }),
    one('proved', 'kex curve25519-sha256 alone', { kex: ['curve25519-sha256'] }),
    one('refused', 'kex curve25519-sha256@libssh.org alone', {
        kex: ['curve25519-sha256@libssh.org'],
    }),
    one('refused', 'kex ecdh-sha2-nistp256 alone', { kex: ['ecdh-sha2-nistp256'] }),
    one('refused', 'kex diffie-hellman-group14-sha256 alone', {
        kex: ['diffie-hellman-group14-sha256'],
    }),
    one('refused', 'cipher aes128-ctr alone', { cipher: ['aes128-ctr'] }),
    one('refused', 'cipher aes256-ctr alone', { cipher: ['aes256-ctr'] }),
    one('refused', 'cipher aes128-ctr with mac hmac-sha2-256-etm alone', {
        cipher: ['aes128-ctr'],
        hmac: ['hmac-sha2-256-etm@openssh.com'],
    }),
    one('proved', 'mac hmac-sha1 alone: an AEAD cipher negotiates no MAC', {
        hmac: ['hmac-sha1'],
    }),
    one('refused', 'compression zlib@openssh.com alone', { compress: ['zlib@openssh.com'] }),
    one('refused', 'host key ssh-ed25519 alone', { serverHostKey: ['ssh-ed25519'] }),
    one('refused', 'host key rsa-sha2-256 alone', { serverHostKey: ['rsa-sha2-256'] }),
];
