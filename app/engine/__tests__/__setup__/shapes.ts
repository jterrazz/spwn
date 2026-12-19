import type { Handler } from '@spwn/core/kernel/call/call';
import { kept } from '@spwn/core/kernel/secret/screen';

import { failing, inner, leaked, watch } from './specimens.ts';

// value: one secret: the family it was drawn from, its clear bytes, and the text those bytes read as.
export type Drawn = { readonly family: string; readonly plain: Uint8Array; readonly text: string };

// value: one secret as a shape of the screen writes it: the words it is written in, and the part that must never
// cross.
export type Shaped = { readonly family: string; readonly plain: string; readonly words: string };

export type Draw = (below: number) => number;

const decoder = new TextDecoder();
const encoder = new TextEncoder();

export function drawn(family: string, plain: Uint8Array): Drawn {
    return { family, plain, text: decoder.decode(plain) };
}

// value: the Lehmer generator of Park and Miller, seeded, so a round draws the same secrets on every run and host.
// The oracle draws from Go's PCG under a seed each run prints; this port draws from one fixed seed.
export function drawer(seed: number): Draw {
    let state = seed;
    return (below) => {
        state = (state * 48_271) % 2_147_483_647;
        return state % below;
    };
}

function pick(draw: Draw, letters: string, count: number): string {
    return Array.from({ length: count }, () => letters.charAt(draw(letters.length))).join('');
}

// value: a character of a time or a number, which a short secret made of these alone would meet in any log line.
const timeWords = '0123456789:TZ.-+';

const printable = Array.from({ length: 94 }, (_each, at) => String.fromCodePoint(0x21 + at)).join(
    '',
);

function timely(text: string): boolean {
    return Array.from(text).every((letter) => timeWords.includes(letter));
}

// value: one secret of each family no shape of the screen names: bytes of any value, a short printable one, and words
// apart by spaces.
export function unknown(draw: Draw): readonly Drawn[] {
    const raw = Uint8Array.from({ length: 12 + draw(37) }, () => draw(256));
    let short = pick(draw, printable, 4 + draw(4));
    while (timely(short)) {
        short = pick(draw, printable, 4 + draw(4));
    }
    const spaced = Array.from({ length: 2 + draw(3) }, () =>
        pick(draw, 'abcdefghijklmnopqrstuvwxyz', 3 + draw(5)),
    );
    return [
        drawn('random bytes', raw),
        drawn('a short one', encoder.encode(short)),
        drawn('one with spaces', encoder.encode(spaced.join(' '))),
    ];
}

// invariant: a secret the property draws is one the screen leaves whole, alone and among words, so that what keeps it
// from crossing is that it is held as a `Value`, never that a shape of the screen matched it.
export function screenedOut(plain: string): boolean {
    const among = kept(`the tool said ${plain} and stopped`);
    return kept(plain) !== plain || !among.includes(plain);
}

const alnum = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const hex = '0123456789abcdef';

function issuedBy(family: string, parts: readonly string[]): Shaped {
    const plain = parts.join('');
    return { family, plain, words: plain };
}

function uuid(draw: Draw): string {
    return [8, 4, 4, 4, 12].map((length) => pick(draw, hex, length)).join('-');
}

function jwt(draw: Draw): string {
    return [20, 30, 20].map((length) => pick(draw, alnum, length)).join('.');
}

// value: one secret of each shape the kernel's screen names, its body drawn; every issuer prefix is built by join, so
// no file of the repository holds a string a push protection reads as a token.
export function shapes(draw: Draw): readonly Shaped[] {
    const password = `${pick(draw, alnum, 10)}Q9x`;
    const key = ['OPENSSH', 'PRIVATE KEY-----'].join(' ');
    const body = pick(draw, alnum, 64);
    const slack = `${pick(draw, '0123456789', 12)}-${pick(draw, alnum, 24)}`;
    return [
        issuedBy('GitHub', ['g', 'hp_', pick(draw, alnum, 36)]),
        issuedBy('GitHub fine-grained', ['github', '_pat_', pick(draw, alnum, 40)]),
        issuedBy('Anthropic', ['sk-', 'ant-api03-', pick(draw, alnum, 40)]),
        issuedBy('an sk- key', ['s', 'k-', pick(draw, alnum, 24)]),
        issuedBy('Stripe', ['s', 'k_', 'live_', pick(draw, alnum, 24)]),
        issuedBy('npm', ['n', 'pm_', pick(draw, alnum, 36)]),
        issuedBy('GitLab', ['gl', 'pat-', pick(draw, alnum, 24)]),
        issuedBy('a container registry', ['d', 'ckr_pat_', pick(draw, alnum, 24)]),
        issuedBy('DigitalOcean', ['d', 'op_v1_', pick(draw, hex, 64)]),
        issuedBy('Google', ['AI', 'za', pick(draw, alnum, 35)]),
        issuedBy('Slack', ['xo', 'xb-', slack]),
        issuedBy('a Slack app', ['xa', 'pp-', '1-', pick(draw, alnum, 24)]),
        issuedBy('AWS', ['AK', 'IA', pick(draw, upper, 16)]),
        issuedBy('a JWT', ['eyJ', jwt(draw)]),
        issuedBy('a mixed run', ['A', pick(draw, alnum, 29 + draw(30)), 'z7']),
        issuedBy('a uuid', [uuid(draw)]),
        {
            family: 'a private key',
            plain: body,
            words: `-----BEGIN ${key}\n${body}\n-----END ${key}`,
        },
        {
            family: "a URL's password",
            plain: password,
            words: `https://bot:${password}@git.example/o/r`,
        },
        {
            family: 'an Authorization header',
            plain: password,
            words: `Authorization: Bearer ${password}`,
        },
        {
            family: 'a query named for a token',
            plain: password,
            words: `GET /hook?id=4&access_token=${password} 401`,
        },
    ];
}

// value: an error whose stack, and nothing else, names the words.
function stacked(words: string): Error {
    const error = new Error('the step broke');
    error.stack = `Error: ${words}\n    at step (${words}:1:1)`;
    return error;
}

// value: an error whose cause, as JavaScript chains it, holds a cause that holds a failure about the words.
function chained(words: string): Error {
    const deepest = inner.because(words, new Error(words, { cause: words }));
    return new Error('the tool failed', {
        cause: new Error(`deeper: ${words}`, { cause: deepest }),
    });
}

// value: every way a failure carries words in clear: its subject, the words of its cause, a cause within its cause as
// JavaScript chains it with a failure held behind it, an error the call owes no declaration, the stack of its cause,
// and a slip of the code that names it; and a watch that fails on them.
export function clear(words: string): readonly Handler[] {
    return [
        failing('subject', () => leaked.of(`signed with ${words}`)),
        failing('cause', () => leaked.because('the step', new Error(`the tool said ${words}`))),
        failing('chained', () => leaked.because('the step', chained(words))),
        failing('undeclared', () => new Error(`the tool said ${words}`)),
        failing('stacked', () => leaked.because('the step', stacked(words))),
        failing('slip', () => new TypeError(`${words} is not a function`)),
        watch('progress', async () => {
            await Promise.reject(leaked.because(words, new Error(words)));
        }),
    ];
}
