import { marshal } from '../../../../kernel/call/json.ts';
import { duplicate, ownKey } from '../../contract/device.ts';
import type { BookDocument, Entry } from '../../contract/device.ts';
import { decoded, same } from './key.ts';
import type { Crypto, Fingerprint } from './key.ts';

// value: the highest generation the book is written at, past any count of pairings and forgettings, so the next one
// never overflows and a head above it is one Spwn never wrote. It is the last integer a reader in JavaScript holds
// exactly, and the generations are held as big integers so the one past it is told apart from it.
export const maxGeneration = 2n ** 53n;

// value: what this Mac last wrote of its book, as the keychain keeps it: the generation, raised by every pairing and
// forgetting, and the SHA-256 of the book as written. The zero head is a Mac that never wrote one.
export type Head = { readonly digest: string; readonly generation: bigint };

const encoder = new TextEncoder();

const whole = /^[0-9]+$/u;

function hex(bytes: Uint8Array): string {
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// value: the words this Mac's device key signs for one entry, so an entry written by anything but this Mac's engine is
// never trusted.
export function message(entry: Entry): Uint8Array {
    return encoder.encode(
        `spwn device seal\n${entry.name}\n${entry.fingerprint}\n${entry.channels.join(',')}\n${entry.added}`,
    );
}

// invariant: an entry is trusted only when its seal is this Mac's signature of its words.
export function sealed(crypto: Crypto, entry: Entry, own: Uint8Array | undefined): boolean {
    const signature = decoded(entry.seal);
    return (
        own !== undefined &&
        signature !== undefined &&
        crypto.verifies(own, message(entry), signature)
    );
}

// invariant: a change writes one generation past the one the keychain anchors, and never past the last: at the last,
// the generation stays and the digest alone tells two books apart.
export function next(anchored: bigint): bigint {
    return (anchored < maxGeneration - 1n ? anchored : maxGeneration - 1n) + 1n;
}

// value: the book as a change reads it: its generation and its devices, each with its seal.
export class Book {
    readonly generation: bigint;
    readonly devices: readonly Entry[];
    readonly #crypto: Crypto;

    constructor(crypto: Crypto, generation = 0n, devices: readonly Entry[] = []) {
        this.#crypto = crypto;
        this.generation = generation;
        this.devices = devices;
    }

    with(generation: bigint, devices: readonly Entry[] = this.devices): Book {
        return new Book(this.#crypto, generation, devices);
    }

    // value: the document the memory keeps, its keys in the order the Go writes them.
    document(): BookDocument {
        return {
            generation: this.generation.toString(),
            devices: this.devices.map((one) => ({
                name: one.name,
                fingerprint: one.fingerprint,
                channels: one.channels,
                added: one.added,
                seal: one.seal,
            })),
        };
    }

    // invariant: the digest covers the generation and every byte of every entry, its seal included, in the order the
    // entries were paired.
    digest(): string {
        return hex(this.#crypto.digest(encoder.encode(marshal(this.document()))));
    }

    // invariant: a book is the one this Mac last wrote when the head the keychain holds is its generation and its
    // digest; with no head kept, only the book never written is, the empty one. A head past the last generation is one
    // Spwn never wrote, so it anchors nothing.
    anchored(head: Head, kept: boolean): boolean {
        if (!kept) {
            return this.generation === 0n && this.devices.length === 0;
        }
        return (
            head.generation >= 1n &&
            head.generation <= maxGeneration &&
            this.generation === head.generation &&
            this.digest() === head.digest
        );
    }

    head(): Head {
        return { digest: this.digest(), generation: this.generation };
    }

    // invariant: a book holds each name once and each key once, and never this Mac's own key; an entry whose seal
    // failed gives way to the device paired again under its name or by its key.
    admit(entry: Entry, own: Fingerprint, key: Uint8Array | undefined): Book {
        if (same(this.#crypto, entry.fingerprint, own)) {
            throw ownKey.of(entry.name);
        }
        const kept: Entry[] = [];
        for (const held of this.devices) {
            const alike =
                held.name === entry.name || same(this.#crypto, held.fingerprint, entry.fingerprint);
            if (alike && sealed(this.#crypto, held, key)) {
                throw duplicate.of(`${entry.name}: ${held.name}`);
            }
            if (!alike) {
                kept.push(held);
            }
        }
        return this.with(this.generation, [...kept, entry]);
    }

    forget(name: string): readonly [Book, boolean] {
        const kept = this.devices.filter((held) => held.name !== name);
        return [this.with(this.generation, kept), kept.length !== this.devices.length];
    }

    // invariant: the holder of a key is the trusted entry of that key alone: every entry is compared, so the time a
    // refusal takes says nothing of where in the book a key would have been.
    holder(presented: Fingerprint, key: Uint8Array | undefined): Entry | undefined {
        let found: Entry | undefined;
        for (const entry of this.devices) {
            if (
                same(this.#crypto, entry.fingerprint, presented) &&
                sealed(this.#crypto, entry, key) &&
                found === undefined
            ) {
                found = entry;
            }
        }
        return found;
    }
}

// invariant: a book is read from its document whole; a generation that is no number Spwn writes reads as one past the
// last, which no head anchors.
export function fromDocument(crypto: Crypto, document: BookDocument): Book {
    const generation = whole.test(document.generation)
        ? BigInt(document.generation)
        : maxGeneration + 1n;
    return new Book(crypto, generation > maxGeneration ? maxGeneration + 1n : generation, [
        ...document.devices,
    ]);
}
