import { badChannels, badKey, badName } from '../../contract/device.ts';

// value: the two kinds of public key a device is paired by: the one a Secure Enclave holds, and the one an ssh key of
// a phone or a terminal holds.
const enclaveKind = 'ecdsa-sha2-nistp256';
const sshKind = 'ssh-ed25519';
const curve = 'nistp256';

// value: a public key as the book knows it: its fingerprint alone. The key itself is never kept, so nothing the
// program prints or remembers can hand it back.
export type Fingerprint = string;

// value: what the key asks of a cipher, handed in by the brick's one adapter, since a domain reaches no module of the
// runtime: the SHA-256 of bytes, two runs of bytes compared in a time that does not depend on where they first differ,
// and whether a signature, in ASN.1, is of the SHA-256 of a message by the P-256 key at an uncompressed point.
export type Crypto = {
    readonly digest: (data: Uint8Array) => Uint8Array;
    readonly equal: (a: Uint8Array, b: Uint8Array) => boolean;
    readonly verifies: (point: Uint8Array, message: Uint8Array, signature: Uint8Array) => boolean;
};

// value: the public half of an enclave key, read whole: its point on P-256, uncompressed, and its fingerprint.
export type Public = { readonly fingerprint: Fingerprint; readonly point: Uint8Array };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: what Go's `strings.Fields` and `strings.TrimSpace` take for a space: Unicode's white space, which is not
// JavaScript's `\s` (it holds no U+0085 and holds U+FEFF).
const space = '\t\n\v\f\r \u0085   -     　';
const spaces = new RegExp(`[${space}]+`, 'u');
const edges = new RegExp(`^[${space}]+|[${space}]+$`, 'gu');

function fields(line: string): readonly string[] {
    return line.split(spaces).filter((one) => one !== '');
}

export function trimmed(text: string): string {
    return text.replaceAll(edges, '');
}

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const padded = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;

// invariant: base64 is read as Go's `base64.StdEncoding` reads it: the standard alphabet alone, padded to whole
// quads, `=` at the end alone; anything else reads to nothing.
export function decoded(text: string): Uint8Array | undefined {
    if (!padded.test(text)) {
        return undefined;
    }
    const bytes: number[] = [];
    let bits = 0;
    let held = 0;
    for (const letter of text.replaceAll('=', '')) {
        held = (held << 6) | alphabet.indexOf(letter);
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((held >> bits) & 0xff);
        }
    }
    return Uint8Array.from(bytes);
}

// value: bytes as Go's `base64.StdEncoding` writes them, padded, or, unpadded, as its `RawStdEncoding` does.
export function encoded(bytes: Uint8Array, pad = true): string {
    let text = '';
    for (let at = 0; at < bytes.length; at += 3) {
        const chunk = ((bytes[at] ?? 0) << 16) | ((bytes[at + 1] ?? 0) << 8) | (bytes[at + 2] ?? 0);
        const letters = Math.min(4, Math.ceil(((bytes.length - at) * 8) / 6));
        for (let one = 0; one < 4; one += 1) {
            text +=
                one < letters ? (alphabet[(chunk >> (18 - one * 6)) & 0x3f] ?? '') : pad ? '=' : '';
        }
    }
    return text;
}

function field(blob: Uint8Array): readonly [value: Uint8Array, rest: Uint8Array] | undefined {
    if (blob.length < 4) {
        return undefined;
    }
    const length = new DataView(blob.buffer, blob.byteOffset, 4).getUint32(0);
    if (length > blob.length - 4) {
        return undefined;
    }
    return [blob.subarray(4, 4 + length), blob.subarray(4 + length)];
}

// value: P-256, as SEC 2 lays it out: the prime of its field and the constant of its equation.
const prime =
    0xff_ff_ff_ff_00_00_00_01_00_00_00_00_00_00_00_00_00_00_00_00_ff_ff_ff_ff_ff_ff_ff_ff_ff_ff_ff_ffn;
const constant =
    0x5a_c6_35_d8_aa_3a_93_e7_b3_eb_bd_55_76_98_86_bc_65_1d_06_b0_cc_53_b0_f6_3b_ce_3c_3e_27_d2_60_4bn;

function integer(bytes: Uint8Array): bigint {
    return bytes.reduce((sum, byte) => (sum << 8n) | BigInt(byte), 0n);
}

// invariant: a point is read as Go's `ecdsa.ParseUncompressedPublicKey` reads one: 65 bytes, uncompressed, each
// coordinate below the prime, and on the curve, `y² = x³ - 3x + b`.
function onCurve(point: Uint8Array): boolean {
    if (point.length !== 65 || point[0] !== 4) {
        return false;
    }
    const x = integer(point.subarray(1, 33));
    const y = integer(point.subarray(33));
    if (x >= prime || y >= prime) {
        return false;
    }
    return (y * y - (x * x * x - 3n * x + constant)) % prime === 0n;
}

// invariant: a blob is read whole, as RFC 4253 section 6.6 and RFC 5656 section 3.1 lay it out: its type, then its
// point, and not one byte more. It answers the point it holds.
function whole(kind: string, blob: Uint8Array): Uint8Array | undefined {
    const [got, body] = field(blob) ?? [];
    if (got === undefined || body === undefined || decoder.decode(got) !== kind) {
        return undefined;
    }
    if (kind === sshKind) {
        const [point, rest] = field(body) ?? [];
        return point?.length === 32 && rest?.length === 0 ? point : undefined;
    }
    const [named, after] = field(body) ?? [];
    if (named === undefined || after === undefined || decoder.decode(named) !== curve) {
        return undefined;
    }
    const [point, rest] = field(after) ?? [];
    return point !== undefined && rest?.length === 0 && onCurve(point) ? point : undefined;
}

// value: OpenSSH's fingerprint of a key blob: `SHA256:` and the unpadded base64 of its digest.
export function of(crypto: Crypto, blob: Uint8Array): Fingerprint {
    return `SHA256:${encoded(crypto.digest(blob), false)}`;
}

// invariant: a public key line is `<type> <base64> [comment]`, read whole. Only a public key is read: a private key,
// or anything else, is refused without a word of it repeated.
export function read(crypto: Crypto, line: string, name: string): Fingerprint {
    const [kind = '', written] = fields(line);
    const blob = written === undefined ? undefined : decoded(written);
    if (
        (kind !== enclaveKind && kind !== sshKind) ||
        blob === undefined ||
        whole(kind, blob) === undefined
    ) {
        throw badKey.of(name);
    }
    return of(crypto, blob);
}

// invariant: two fingerprints are compared in a time that does not depend on where they first differ, so a far peer
// that presents keys learns nothing of the book from how long its refusal took.
export function same(crypto: Crypto, a: Fingerprint, b: Fingerprint): boolean {
    return crypto.equal(encoder.encode(a), encoder.encode(b));
}

// value: the public half of this Mac's device key, as the line its enclave answers, read for its point.
export function publicOf(crypto: Crypto, line: string): Public | undefined {
    const [kind, written] = fields(line);
    const blob = written === undefined ? undefined : decoded(written);
    const point = kind === enclaveKind && blob !== undefined ? whole(enclaveKind, blob) : undefined;
    return point === undefined || blob === undefined
        ? undefined
        : { fingerprint: of(crypto, blob), point };
}

// invariant: a key proves a message only as an enclave signs one: the line is an `ecdsa-sha2-nistp256` key read whole,
// and its signature, in ASN.1, is of the SHA-256 of the message. Any other key, or a signature of anything else,
// proves nothing.
export function proves(
    crypto: Crypto,
    line: string,
    message: Uint8Array,
    signature: Uint8Array,
): boolean {
    const found = publicOf(crypto, line);
    return found !== undefined && crypto.verifies(found.point, message, signature);
}

const nameOf = /^[a-z][a-z0-9-]{0,62}$/u;

// invariant: a device is named as a machine is: a small letter, then small letters, digits and dashes, 63 at most, so
// its name can never reach a path, a flag or another device's prefix.
export function named(name: string): void {
    if (!nameOf.test(name)) {
        throw badName.of(name);
    }
}

// value: two names in the order of their code points, which is the order of their UTF-8 bytes, as Go sorts them.
export function byPoints(a: string, b: string): number {
    const left = [...a].map((one) => one.codePointAt(0) ?? 0);
    const right = [...b].map((one) => one.codePointAt(0) ?? 0);
    for (let at = 0; at < Math.min(left.length, right.length); at += 1) {
        const differ = (left[at] ?? 0) - (right[at] ?? 0);
        if (differ !== 0) {
            return differ;
        }
    }
    return left.length - right.length;
}

// invariant: a device may use the channels it was paired for, each a family of the program's calls, each named once
// and kept sorted; none named is every channel the program has.
export function channels(written: string, families: readonly string[]): readonly string[] {
    if (trimmed(written) === '') {
        return families.toSorted(byPoints);
    }
    const chosen: string[] = [];
    for (const one of written.split(',')) {
        const word = trimmed(one);
        if (!families.includes(word) || chosen.includes(word)) {
            throw badChannels.of(written);
        }
        chosen.push(word);
    }
    return chosen.toSorted(byPoints);
}
