import { badChannels, badKey, badName } from '../../contract/modes.ts';

// value: the two kinds of public key a device is paired by: the one a Secure Enclave holds, and the one an ssh key of
// a phone or a terminal holds.
const enclaveKind = 'ecdsa-sha2-nistp256';
const sshKind = 'ssh-ed25519';
const curve = 'nistp256';

// value: a public key as the book knows it: its fingerprint alone. The key itself is never kept, so nothing the
// program prints or remembers can hand it back.
export type Fingerprint = string;

// value: what the key asks of a cipher, handed in by the brick's one adapter, since a domain reaches no module of the
// runtime: text to its UTF-8 bytes and back, the SHA-256 of bytes, two runs of bytes compared in a time that does not
// depend on where they first differ, and whether a signature, in ASN.1, is of the SHA-256 of a message by the P-256
// key at an uncompressed point.
export type Crypto = {
    readonly decode: (bytes: Uint8Array) => string;
    readonly digest: (data: Uint8Array) => Uint8Array;
    readonly encode: (text: string) => Uint8Array;
    readonly equal: (a: Uint8Array, b: Uint8Array) => boolean;
    readonly verifies: (point: Uint8Array, message: Uint8Array, signature: Uint8Array) => boolean;
};

// value: the public half of an enclave key, read whole: its point on P-256, uncompressed, and its fingerprint.
export type Public = { readonly fingerprint: Fingerprint; readonly point: Uint8Array };

// value: what Go's `strings.Fields` and `strings.TrimSpace` take for a space: Unicode's white space, which is not
// JavaScript's `\s` (it holds no U+0085 and holds U+FEFF).
const space = String.raw`\t\n\v\f\r \u0085   -     　`;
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
        held = held * 64 + alphabet.indexOf(letter);
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            const unit = 2 ** bits;
            bytes.push(Math.floor(held / unit));
            held %= unit;
        }
    }
    return Uint8Array.from(bytes);
}

function letterAt(chunk: number, at: number): string {
    return alphabet[Math.floor(chunk / 64 ** (3 - at)) % 64] ?? '';
}

// value: bytes as Go's `base64.StdEncoding` writes them, padded, or, unpadded, as its `RawStdEncoding` does.
export function encoded(bytes: Uint8Array, pad = true): string {
    let text = '';
    for (let at = 0; at < bytes.length; at += 3) {
        const chunk = (bytes[at] ?? 0) * 65_536 + (bytes[at + 1] ?? 0) * 256 + (bytes[at + 2] ?? 0);
        const letters = Math.min(4, Math.ceil(((bytes.length - at) * 8) / 6));
        for (let one = 0; one < 4; one += 1) {
            if (one < letters) {
                text += letterAt(chunk, one);
            } else if (pad) {
                text += '=';
            }
        }
    }
    return text;
}

function field(
    blob: Uint8Array | undefined,
): readonly [value: Uint8Array, rest: Uint8Array] | undefined {
    if (blob === undefined || blob.length < 4) {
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
    return bytes.reduce((sum, byte) => sum * 256n + BigInt(byte), 0n);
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

function body(cipher: Crypto, kind: string, blob: Uint8Array): Uint8Array | undefined {
    const [got, rest] = field(blob) ?? [];
    return got !== undefined && cipher.decode(got) === kind ? rest : undefined;
}

function last(from: Uint8Array | undefined): Uint8Array | undefined {
    const [one, rest] = field(from) ?? [];
    return rest?.length === 0 ? one : undefined;
}

function wholeSsh(cipher: Crypto, blob: Uint8Array): Uint8Array | undefined {
    const point = last(body(cipher, sshKind, blob));
    return point?.length === 32 ? point : undefined;
}

function wholeEnclave(cipher: Crypto, blob: Uint8Array): Uint8Array | undefined {
    const [curved, after] = field(body(cipher, enclaveKind, blob)) ?? [];
    if (curved === undefined || cipher.decode(curved) !== curve) {
        return undefined;
    }
    const point = last(after);
    return point !== undefined && onCurve(point) ? point : undefined;
}

// invariant: a blob is read whole, as RFC 4253 section 6.6 and RFC 5656 section 3.1 lay it out, not one byte more.
function whole(cipher: Crypto, kind: string, blob: Uint8Array): Uint8Array | undefined {
    return kind === sshKind ? wholeSsh(cipher, blob) : wholeEnclave(cipher, blob);
}

// value: OpenSSH's fingerprint of a key blob: `SHA256:` and the unpadded base64 of its digest.
export function of(cipher: Crypto, blob: Uint8Array): Fingerprint {
    return `SHA256:${encoded(cipher.digest(blob), false)}`;
}

// invariant: a public key line is `<type> <base64> [comment]`, read whole. Only a public key is read: a private key,
// or anything else, is refused without a word of it repeated.
export function read(cipher: Crypto, line: string, name: string): Fingerprint {
    const [kind = '', written] = fields(line);
    const blob = written === undefined ? undefined : decoded(written);
    if (
        (kind !== enclaveKind && kind !== sshKind) ||
        blob === undefined ||
        whole(cipher, kind, blob) === undefined
    ) {
        throw badKey.of(name);
    }
    return of(cipher, blob);
}

// invariant: two fingerprints are compared in a time that does not depend on where they first differ.
export function same(cipher: Crypto, a: Fingerprint, b: Fingerprint): boolean {
    return cipher.equal(cipher.encode(a), cipher.encode(b));
}

// value: the public half of this Mac's device key, as the line its enclave answers, read for its point.
export function publicOf(cipher: Crypto, line: string): Public | undefined {
    const [kind, written] = fields(line);
    const blob = written === undefined ? undefined : decoded(written);
    const point =
        kind === enclaveKind && blob !== undefined ? whole(cipher, enclaveKind, blob) : undefined;
    return point === undefined || blob === undefined
        ? undefined
        : { fingerprint: of(cipher, blob), point };
}

// invariant: a key proves a message only as an enclave signs one, an `ecdsa-sha2-nistp256` key and its ASN.1 signature.
export function proves(
    cipher: Crypto,
    line: string,
    message: Uint8Array,
    signature: Uint8Array,
): boolean {
    const found = publicOf(cipher, line);
    return found !== undefined && cipher.verifies(found.point, message, signature);
}

const nameOf = /^[a-z][a-z0-9-]{0,62}$/u;

// invariant: a device is named as a machine is: a small letter, then small letters, digits and dashes, 63 at most, so
// its name can never reach a path, a flag or another device's prefix.
export function named(name: string): void {
    if (!nameOf.test(name)) {
        throw badName.of(name);
    }
}

function pointsOf(name: string): readonly number[] {
    return Array.from(name, (one) => one.codePointAt(0) ?? 0);
}

// value: two names in the order of their code points, which is the order of their UTF-8 bytes, as Go sorts them.
export function byPoints(a: string, b: string): number {
    const left = pointsOf(a);
    const right = pointsOf(b);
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
