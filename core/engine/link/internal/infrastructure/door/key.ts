import { BaseAgent, utils } from 'ssh2';
import type { Algorithms, Negotiated, ParsedKey } from 'ssh2';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { blobOf, lineOf, marshal, mpint, typeOf } from './ssh.ts';
import { Started } from './started.ts';

// value: this Mac's device key as the door holds it: its public line, and its signature of a message, in ASN.1, of
// the SHA-256 of that message, as an enclave signs, with the line of the key that signed. None of either is a Mac that
// holds no device key.
export type Key = {
    readonly own?: ((context: Context) => Promise<string>) | undefined;
    readonly sign?:
        | ((
              context: Context,
              message: Uint8Array,
          ) => Promise<readonly [line: string, signature: Uint8Array]>)
        | undefined;
};

const p256 = 'ecdsa-sha2-nistp256';

// value: the one key type a Mac's device key is, and the one the door and its dialer sign with.
export function signing(): readonly string[] {
    return [p256];
}

// invariant: the door and its dialer speak only these key exchanges, ciphers and MACs: a library default never widens
// the link, since every list is set here and none is left empty for the library to fill. The Go link's
// `mlkem768x25519-sha256` and `chacha20-poly1305@openssh.com` are not among them: ssh2 on Bun speaks neither
// (`specs/port/divergences.md`, "The link's transport").
export function algorithms(serverHostKey: readonly string[]): Algorithms {
    return {
        cipher: ['aes256-gcm@openssh.com', 'aes128-gcm@openssh.com'],
        compress: ['none'],
        hmac: ['hmac-sha2-256-etm@openssh.com', 'hmac-sha2-512-etm@openssh.com'],
        kex: ['curve25519-sha256'],
        serverHostKey: [...serverHostKey],
    };
}

// invariant: a link stands only on the tuple its lists allow: the one exchange, the host key asked, a cipher of the
// list each way, the MAC a GCM cipher carries in itself (none) and no compression. A library that negotiated anything
// else is refused at the handshake, whatever it says it supports.
export function agreed(negotiated: Negotiated, serverHostKey: readonly string[]): boolean {
    const lists = algorithms(serverHostKey);
    const way = (one: Negotiated['cs']): boolean =>
        lists.cipher.includes(one.cipher) &&
        one.compress === 'none' &&
        (one.mac === '' || lists.hmac.includes(one.mac));
    return (
        lists.kex.includes(negotiated.kex) &&
        lists.serverHostKey.includes(negotiated.serverHostKey) &&
        way(negotiated.cs) &&
        way(negotiated.sc)
    );
}

// value: whether a connection's key exchange was the strict one, which ssh2 holds on the protocol it speaks once it
// has read the peer's KEXINIT: true when the peer asked for it with `kex-strict-c-v00@openssh.com`. Both clients of
// the door, the Go dial and the TypeScript dial, send that marker, and a peer that does not is refused.
export function strict(connection: object): boolean {
    const protocol: unknown = Reflect.get(connection, '_protocol');
    return (
        typeof protocol === 'object' &&
        protocol !== null &&
        Reflect.get(protocol, '_strictMode') === true
    );
}

// value: the cut of what broke while a key signed, with what it said.
export const broke = 'the door broke while it answered a connection';

// value: the two integers of an ASN.1 ECDSA signature, none when the bytes are anything else or hold more.
function integers(der: Uint8Array): readonly [Uint8Array, Uint8Array] | undefined {
    const bytes = Buffer.from(der);
    if (
        bytes[0] !== 0x30 ||
        bytes[1] === undefined ||
        bytes[1] >= 0x80 ||
        bytes[1] + 2 !== bytes.length
    ) {
        return undefined;
    }
    const r = integerAt(bytes, 2);
    const s = r === undefined ? undefined : integerAt(bytes, r.end);
    if (r === undefined || s === undefined || s.end !== bytes.length) {
        return undefined;
    }
    return [r.value, s.value];
}

type Integer = { end: number; value: Buffer };

function integerAt(bytes: Buffer, at: number): Integer | undefined {
    const size = bytes[at + 1];
    if (bytes[at] !== 0x02 || size === undefined || size === 0 || size >= 0x80) {
        return undefined;
    }
    const end = at + 2 + size;
    return end > bytes.length ? undefined : { end, value: bytes.subarray(at + 2, end) };
}

// value: the device key as ssh signs with it: its line, its blob, the key ssh2 reads, and a signature of a message
// in ASN.1, as the enclave gives it.
export type Signer = {
    readonly blob: Buffer;
    readonly line: string;
    readonly parsed: ParsedKey;
    readonly sign: (message: Uint8Array) => Promise<Buffer>;
};

export function parsedOf(line: string): ParsedKey {
    const parsed = utils.parseKey(line);
    if (parsed instanceof Error || Array.isArray(parsed)) {
        throw new TypeError(`no public key in ${line}`);
    }
    return parsed;
}

// invariant: the device key signs the message itself, since an enclave hashes what it signs, and only with the key
// the signer stands for; a signature by any other key, or one that is no ASN.1 ECDSA, is refused. What breaks while
// it signs is that signature's error, told to `told`: ssh2 signs the key exchange before any key is proved, so what
// breaks there is told and ends that connection alone, never the engine.
export async function signer(
    context: Context,
    key: Key,
    told?: (error: Error) => void,
): Promise<Signer> {
    const { own, sign } = key;
    if (own === undefined || sign === undefined) {
        throw new Error('this Mac holds no device key');
    }
    const line = await own(context);
    const blob = blobOf(line);
    if (blob === undefined) {
        throw new Error('the device key is no public key line');
    }
    if (typeOf(blob) !== p256) {
        throw new Error(`the device key is ${typeOf(blob)}, not a P-256 key`);
    }
    const said = lineOf(blob);
    const signed = async (message: Uint8Array): Promise<Buffer> => {
        let answered: readonly [string, Uint8Array];
        try {
            answered = await sign(context, message);
        } catch (error) {
            const cut = new Error(
                `${broke}: ${error instanceof Error ? error.message : String(error)}`,
            );
            told?.(cut);
            throw cut;
        }
        const [by, der] = answered;
        if (by.trim().split(/\s+/u).slice(0, 2).join(' ') !== said) {
            throw new Error('the device key changed while it signed');
        }
        if (integers(der) === undefined) {
            throw new Error("the device key's signature is not ASN.1 ECDSA");
        }
        return Buffer.from(der);
    };
    return { blob, line: said, parsed: parsedOf(said), sign: signed };
}

// value: a signature in ASN.1 as ssh words one: the format, then r and s as two `mpint`s.
export function sshSignature(der: Uint8Array): Buffer {
    const parts = integers(der);
    if (parts === undefined) {
        throw new Error("the device key's signature is not ASN.1 ECDSA");
    }
    return marshal(p256, Buffer.concat([mpint(parts[0]), mpint(parts[1])]));
}

// invariant: ssh2's server signs the key exchange with a host key it holds; the door's key is the enclave's, so the
// host key handed is the public key with its signature replaced by the enclave's, answered later, as the patch of
// ssh2 (`specs/port/ssh-settle/ssh2@1.17.0.patch`, plan amendment 52) lets a server host key do, and a placeholder
// where ssh2 asks for a private key it never reads. `judged` runs before each signature: what it throws is that
// signature's refusal, and the enclave is never asked.
export function hostKeyOf(own: Signer, judged: () => void = () => undefined): ParsedKey {
    return Object.assign(parsedOf(own.line), {
        getPrivatePEM: (): string => 'held by the enclave',
        sign: async (data: Buffer): Promise<Buffer> => {
            judged();
            return await own.sign(data);
        },
    });
}

// value: the device key as ssh2's client logs in with it: an agent of one key, whose signature is the enclave's,
// asked through a callback, so a signer that answers later fits.
export class Enclave extends BaseAgent {
    readonly #own: Signer;
    readonly #started = new Started();

    constructor(own: Signer) {
        super();
        this.#own = own;
    }

    override getIdentities = (
        callback: (error: Error | null, keys?: ParsedKey[]) => void,
    ): void => {
        callback(null, [this.#own.parsed]);
    };

    override sign = (
        _key: ParsedKey,
        data: Buffer,
        _options: { hash?: string },
        callback: (error: Error | null, signature?: Buffer) => void,
    ): void => {
        this.#started.hold(this.#answer(data, callback));
    };

    // value: once every signature asked of it has answered, so the dial that logged in with it holds none still open.
    async settled(): Promise<void> {
        await this.#started.settled();
    }

    async #answer(
        data: Buffer,
        callback: (error: Error | null, signature?: Buffer) => void,
    ): Promise<void> {
        let signature: Buffer;
        try {
            signature = await this.#own.sign(data);
        } catch (error) {
            callback(error instanceof Error ? error : new Error(String(error)));
            return;
        }
        callback(null, signature);
    }
}
