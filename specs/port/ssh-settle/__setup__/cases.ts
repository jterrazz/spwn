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

// value: one peer's offer, and what each end of the link must make of it: `ts` the TypeScript end on ssh2 and `go`
// the Go end, asked by the same ssh2 peer. The two ends differ in two named places, and each is a finding:
// `chacha20-poly1305@openssh.com` is not offered by ssh2 on Bun, so no peer made of ssh2 can ask either end for it, and
// `curve25519-sha256@libssh.org`, the older name of the exchange `key.go` names, which x/crypto offers and accepts
// beside it and the link this port ships offers alone.
export interface Case {
    readonly go: Outcome;
    readonly name: string;
    readonly override: Partial<Algorithms>;
    readonly ts: Outcome;
}

const both = (
    outcome: Outcome,
    name: string,
    override: Partial<Algorithms>,
    go: Outcome = outcome,
): Case => ({ go, name, override, ts: outcome });

export const algorithmCases: readonly Case[] = [
    both('unoffered', 'cipher chacha20-poly1305@openssh.com alone', {
        cipher: ['chacha20-poly1305@openssh.com'],
    }),
    both('proved', 'cipher aes256-gcm@openssh.com alone', { cipher: ['aes256-gcm@openssh.com'] }),
    both('proved', 'cipher aes128-gcm@openssh.com alone', { cipher: ['aes128-gcm@openssh.com'] }),
    both('proved', 'mac hmac-sha2-256-etm@openssh.com alone', {
        hmac: ['hmac-sha2-256-etm@openssh.com'],
    }),
    both('proved', 'mac hmac-sha2-512-etm@openssh.com alone', {
        hmac: ['hmac-sha2-512-etm@openssh.com'],
    }),
    both('proved', 'kex curve25519-sha256 alone', { kex: ['curve25519-sha256'] }),
    both(
        'refused',
        'kex curve25519-sha256@libssh.org alone',
        { kex: ['curve25519-sha256@libssh.org'] },
        'proved',
    ),
    both('refused', 'kex ecdh-sha2-nistp256 alone', { kex: ['ecdh-sha2-nistp256'] }),
    both('refused', 'kex diffie-hellman-group14-sha256 alone', {
        kex: ['diffie-hellman-group14-sha256'],
    }),
    both('refused', 'cipher aes128-ctr alone', { cipher: ['aes128-ctr'] }),
    both('refused', 'cipher aes256-ctr alone', { cipher: ['aes256-ctr'] }),
    both('refused', 'cipher aes128-ctr with mac hmac-sha2-256-etm alone', {
        cipher: ['aes128-ctr'],
        hmac: ['hmac-sha2-256-etm@openssh.com'],
    }),
    both(
        'proved',
        'mac hmac-sha1 alone: an AEAD cipher negotiates no MAC, in x/crypto as in ssh2',
        {
            hmac: ['hmac-sha1'],
        },
    ),
    both('refused', 'compression zlib@openssh.com alone', { compress: ['zlib@openssh.com'] }),
    both('refused', 'host key ssh-ed25519 alone', { serverHostKey: ['ssh-ed25519'] }),
    both('refused', 'host key rsa-sha2-256 alone', { serverHostKey: ['rsa-sha2-256'] }),
];
