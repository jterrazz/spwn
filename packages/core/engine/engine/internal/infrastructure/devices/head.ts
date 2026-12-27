import type { Anchor, Head } from '../../../../device/composition.ts';
import { otherBuild, unchecked } from '../../../../device/contract/modes.ts';
import type { KeychainDoor } from '../../../../system/contract/local.ts';

// value: the item of the head in the login keychain, an item of its own under spwn's service; errSecItemNotFound;
// errSecNoAccessForItem and errSecInvalidOwnerEdit, by which an open keychain keeps an item from a build signed
// otherwise than the one that wrote it; and the head that anchors no book.
const item = 'device.head';
const notFound = -25_300;
const kept: ReadonlySet<number> = new Set([-25_243, -25_244]);
const none: Head = { digest: '', generation: 0n };

function refusedBy(status: number): Error {
    return (kept.has(status) ? otherBuild : unchecked).of('the keychain');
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
// and every other answer of the keychain, a locked one first, is an error, never no head; one that keeps the item from
// this build is said as that, never as a lock.
export function anchorOf(door: KeychainDoor, path: string): Anchor {
    return {
        read: async () => {
            const told = await door.read(path, item);
            if ('value' in told) {
                return [headOf(told.value), true];
            }
            if (told.status === notFound) {
                return [none, false];
            }
            throw refusedBy(told.status);
        },
        write: async (_context, head) => {
            const written = JSON.stringify({
                digest: head.digest,
                generation: head.generation.toString(),
            });
            const laid = await door.keep(path, item, new TextEncoder().encode(written));
            if ('status' in laid) {
                throw refusedBy(laid.status);
            }
        },
    };
}
