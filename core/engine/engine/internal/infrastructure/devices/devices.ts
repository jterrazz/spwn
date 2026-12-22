import { createHash, timingSafeEqual } from 'node:crypto';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import type { Anchor, Head, Key } from '../../../../device/composition.ts';
import { noKey, unchecked } from '../../../../device/contract/modes.ts';
import { changed, noFile } from '../../../../system/contract/errors.ts';
import type { Files, Read } from '../../../../system/contract/files.ts';
import type { EnclaveDoor, KeychainDoor, Stat } from '../../../../system/contract/local.ts';
import type { Doors } from '../../application/doors.ts';

// value: where the program keeps the enclave's wrapping of this Mac's device key: one file of its folder of state,
// read whole or not there, and laid whole, closed to everyone but the owner. `lay` answers whether it laid it: it lays
// none where a file stands.
export type Wrapped = {
    readonly read: (context: Context) => Promise<Uint8Array | undefined>;
    readonly lay: (context: Context, bytes: Uint8Array) => Promise<boolean>;
};

// value: the file of the folder of state that keeps the enclave's wrapping of this Mac's device key, the most bytes
// it is read at, and the mode it is made with: the owner's alone.
const wrappedFile = 'device.key';
const most = 8192;
const mode = 0o600;
const unseen = { sum: '', there: false };

// value: a file of the folder of state as it stands there, judged with no link followed, and the user it must be of.
export type Standing = { readonly owner: number; readonly stat: Stat | undefined };

// invariant: the wrapping is kept in one file of the folder of state, made at 0600, read through the door's files,
// which follow no link, and laid whole where no file stands, never over one, another process's laid since among them. A file that is
// not there is no wrapping; every other refusal of the files is an error, never no wrapping; and a file read that is
// not its owner's alone at 0600, one others may have read or written, is no key.
export function keptIn(
    files: () => Promise<Pick<Files, 'read' | 'write'>>,
    standing: (name: string) => Promise<Standing>,
): Wrapped {
    const found = async (context: Context): Promise<Read | undefined> => {
        const below = await files();
        let read: Read;
        try {
            read = await below.read(context, wrappedFile, most);
        } catch (error) {
            if (failure(error)?.mode.code === noFile.code) {
                return undefined;
            }
            throw error;
        }
        const { owner, stat } = await standing(wrappedFile);
        if (stat?.uid !== owner || stat.mode % 0o1000 !== mode) {
            throw noKey.of(`this Mac: ${wrappedFile} is not its owner's alone at 0600`);
        }
        return read;
    };
    return {
        read: async (context) => {
            const read = await found(context);
            return read?.bytes;
        },
        lay: async (context, bytes) => {
            if ((await found(context)) !== undefined) {
                return false;
            }
            const below = await files();
            try {
                await below.write(context, wrappedFile, { data: bytes, mode, seen: unseen });
            } catch (error) {
                if (failure(error)?.mode.code === changed.code) {
                    return false;
                }
                throw error;
            }
            return true;
        },
    };
}

// value: what the doors of a real Mac are made of: the door's acts on its Secure Enclave and its sheet, the file the
// wrapping of its device key is kept in, and the door's keychain acts with the keychain file the head is kept in.
export type Mac = {
    readonly enclave: EnclaveDoor;
    readonly keychain: KeychainDoor;
    readonly kept: Wrapped;
    readonly login: string;
};

// value: the kind of the key an enclave holds, as ssh names it and its curve; the length of a SHA-256; the item of
// the head in the login keychain, an item of its own under spwn's service; errSecItemNotFound; and the head that
// anchors no book.
const kind = 'ecdsa-sha2-nistp256';
const curve = 'nistp256';
const summed = 32;
const item = 'device.head';
const notFound = -25_300;
const none: Head = { digest: '', generation: 0n };

function field(bytes: Uint8Array): Uint8Array {
    const held = new Uint8Array(4 + bytes.length);
    new DataView(held.buffer).setUint32(0, bytes.length);
    held.set(bytes, 4);
    return held;
}

// value: the public line of a point of P-256, as ssh writes one.
function lined(point: Uint8Array): string {
    const encoder = new TextEncoder();
    const blob = Buffer.concat([
        field(encoder.encode(kind)),
        field(encoder.encode(curve)),
        field(point),
    ]);
    return `${kind} ${blob.toString('base64')}`;
}

function sum(bytes: Uint8Array): Uint8Array {
    return Uint8Array.from(createHash('sha256').update(bytes).digest());
}

type Held = { readonly line: string; readonly made: boolean; readonly wrapping: Uint8Array };

// value: the wrapping a file holds after its sum and its length, exactly that many bytes; none when the file holds
// fewer or more.
function whole(file: Uint8Array): Uint8Array | undefined {
    const start = summed + 4;
    const length =
        file.length > start
            ? new DataView(file.buffer, file.byteOffset + summed, 4).getUint32(0)
            : 0;
    if (length === 0 || file.length !== start + length) {
        return undefined;
    }
    return file.subarray(start, start + length);
}

// value: the key a file of this Mac wraps, none when no file stands, and a key made and its wrapping kept: of two
// processes that make one at once, the first to lay its file keeps its key, and the other answers that one.
function wrappingsOf(
    enclave: EnclaveDoor,
    kept: Wrapped,
): {
    readonly found: (context: Context) => Promise<Held | undefined>;
    readonly made: (context: Context) => Promise<Held>;
} {
    const proved = async (wrapping: Uint8Array, why: string): Promise<Uint8Array> => {
        const told = await enclave.public(wrapping);
        if ('status' in told) {
            throw noKey.of(`this Mac: ${why} (${String(told.status)})`);
        }
        return told.value;
    };
    const found = async (context: Context): Promise<Held | undefined> => {
        const file = await kept.read(context);
        if (file === undefined) {
            return undefined;
        }
        const wrapping = whole(file);
        if (wrapping === undefined) {
            throw noKey.of('this Mac: the device key it kept is not whole');
        }
        const point = await proved(wrapping, 'its Secure Enclave refuses the device key it kept');
        if (!timingSafeEqual(sum(point), file.subarray(0, summed))) {
            throw noKey.of('this Mac: the device key it kept is not the key its file names');
        }
        return { line: lined(point), made: false, wrapping };
    };
    const made = async (context: Context): Promise<Held> => {
        const told = await enclave.create();
        if ('status' in told) {
            throw noKey.of('this Mac');
        }
        const point = await proved(told.value, 'its Secure Enclave refuses the key it made');
        if (await kept.lay(context, Buffer.concat([sum(point), field(told.value)]))) {
            return { line: lined(point), made: true, wrapping: told.value };
        }
        const one = await found(context);
        if (one === undefined) {
            throw noKey.of('this Mac: the device key it kept is gone');
        }
        return one;
    };
    return { found, made };
}

// invariant: this Mac's device key is one key of its Secure Enclave, for as long as the file of its wrapping stands.
// The file holds the SHA-256 of the key's public point, then the wrapping after its length: a wrapping the enclave
// refuses, one altered, cut short, grown by bytes after it, or made by another Mac's enclave, and a wrapping of any key but the one the file names are no
// key at all (`device.no-key`), and no key is ever made in the place of one that was kept, since a new key is a new
// Mac to every device paired. A key is made only when no file stands, and only as its line is asked by `public`: `kept`
// looks for it, and a signature is never a reason to make one. Where no enclave makes one this Mac holds
// no device key. The private half is never asked of the door, which has no verb that answers it.
function keyOf(enclave: EnclaveDoor, kept: Wrapped): Key {
    const { found, made } = wrappingsOf(enclave, kept);
    const either = async (context: Context): Promise<Held> => {
        const one = await found(context);
        return one ?? (await made(context));
    };
    let held: Promise<Held> | undefined;
    const own = async (context: Context): Promise<Held> => {
        held ??= either(context);
        try {
            return await held;
        } catch (error) {
            held = undefined;
            throw error;
        }
    };
    const standing = async (context: Context): Promise<Held | undefined> => {
        if (held !== undefined) {
            return await own(context);
        }
        const one = await found(context);
        if (one !== undefined) {
            held ??= Promise.resolve(one);
        }
        return one;
    };
    return {
        kept: async (context) => {
            const one = await standing(context);
            return one?.line;
        },
        make: async (context) => {
            const first = held === undefined;
            const { made: laid } = await own(context);
            return first && laid;
        },
        public: async (context) => {
            const { line } = await own(context);
            return line;
        },
        sign: async (context, message) => {
            const one = await standing(context);
            if (one === undefined) {
                throw noKey.of('this Mac');
            }
            const told = await enclave.sign(one.wrapping, message);
            if ('status' in told) {
                throw noKey.of(
                    `this Mac: its Secure Enclave refused to sign (${String(told.status)})`,
                );
            }
            return told.value;
        },
    };
}

function headOf(bytes: Uint8Array): Head {
    try {
        const told: unknown = JSON.parse(new TextDecoder().decode(bytes));
        const held = typeof told === 'object' && told !== null ? told : {};
        const digest: unknown = Reflect.get(held, 'digest');
        const generation: unknown = Reflect.get(held, 'generation');
        return typeof digest === 'string' &&
            typeof generation === 'string' &&
            /^\d+$/u.test(generation)
            ? { digest, generation: BigInt(generation) }
            : none;
    } catch {
        return none;
    }
}

// invariant: the head is kept in the keychain file named, through the door's keychain acts, which draw no prompt. No
// item is no head; an item that is no head Spwn wrote is a head that anchors no book, so the book is told changed;
// and every other answer of the keychain, a locked one first, is an error, never no head.
function anchorOf(door: KeychainDoor, path: string): Anchor {
    return {
        read: async () => {
            const told = await door.read(path, item);
            if ('value' in told) {
                return [headOf(told.value), true];
            }
            if (told.status === notFound) {
                return [none, false];
            }
            throw unchecked.of('the keychain');
        },
        write: async (_context, head) => {
            const written = JSON.stringify({
                digest: head.digest,
                generation: head.generation.toString(),
            });
            const kept = await door.keep(path, item, new TextEncoder().encode(written));
            if ('status' in kept) {
                throw unchecked.of('the keychain');
            }
        },
    };
}

// invariant: the three doors of a real Mac are made together, of the one door of the system: its device key is its
// enclave's, its owner is asked by its sheet at each asking, a new one every time and with the reason as it is handed,
// and the head of its book is an item of its login keychain.
export function devicesOf(mac: Mac): Doors {
    return {
        anchor: anchorOf(mac.keychain, mac.login),
        key: keyOf(mac.enclave, mac.kept),
        presence: { ask: async (_context, reason) => await mac.enclave.ask(reason) },
    };
}
