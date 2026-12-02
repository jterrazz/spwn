import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import type { KeyObject } from 'node:crypto';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { accepted, compose } from '../../../composition.ts';
import type { Anchor as AnchorDoor, Answer, Device, Head } from '../../../composition.ts';
import { noKey, unchecked } from '../../../contract/device.ts';

const encoder = new TextEncoder();

// value: the moment every fake clock of the proofs reads, in UTC.
export const now = new Date(Date.UTC(2026, 10, 30, 6, 0, 0));

export const clock = { now: (): Date => now };

function field(value: Uint8Array): Uint8Array {
    const out = new Uint8Array(4 + value.length);
    new DataView(out.buffer).setUint32(0, value.length);
    out.set(value, 4);
    return out;
}

function joined(...parts: readonly Uint8Array[]): Uint8Array {
    return Uint8Array.from(parts.flatMap((part) => [...part]));
}

function base64(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('base64');
}

function unpadded(text: string | undefined): Uint8Array {
    return Uint8Array.from(Buffer.from(text ?? '', 'base64url'));
}

// value: the public key line of an enclave key, as a device that pairs by one writes it.
export function line(publicKey: KeyObject): string {
    const { x, y } = publicKey.export({ format: 'jwk' });
    const point = joined(Uint8Array.of(4), unpadded(x), unpadded(y));
    const blob = joined(
        field(encoder.encode('ecdsa-sha2-nistp256')),
        field(encoder.encode('nistp256')),
        field(point),
    );
    return `ecdsa-sha2-nistp256 ${base64(blob)}`;
}

// value: the public key line of a new ssh key, as a phone or a terminal writes it, with a comment.
export function device(): string {
    const blob = joined(field(encoder.encode('ssh-ed25519')), field(randomBytes(32)));
    return `ssh-ed25519 ${base64(blob)} owner@phone`;
}

// value: a device key held in the memory of the process, in place of a Secure Enclave: its public line, and a
// signature of what it is handed. Taken is false for a Mac with no enclave, and breaks makes each signature throw, as
// an enclave whose driver fails.
export class Key {
    taken = true;
    signed = 0;
    breaks = false;
    readonly #private: KeyObject;
    readonly #public: KeyObject;

    constructor() {
        const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
        this.#private = pair.privateKey;
        this.#public = pair.publicKey;
    }

    async public(_context: Context): Promise<string> {
        if (!this.taken) {
            throw noKey.of('this Mac');
        }
        return await Promise.resolve(line(this.#public));
    }

    async sign(_context: Context, message: Uint8Array): Promise<Uint8Array> {
        if (!this.taken) {
            throw noKey.of('this Mac');
        }
        if (this.breaks) {
            throw new Error('the enclave broke while it signed');
        }
        this.signed += 1;
        return await Promise.resolve(
            Uint8Array.from(sign('sha256', message, { dsaEncoding: 'der', key: this.#private })),
        );
    }
}

// value: the sheet that asks the owner at this Mac, answering what it is told to, and keeping each reason it showed.
export class Presence {
    answer: Answer = accepted;
    readonly reasons: string[] = [];

    async ask(_context: Context, reason: string): Promise<Answer> {
        this.reasons.push(reason);
        return await Promise.resolve(this.answer);
    }
}

const none: Head = { digest: '', generation: 0n };

// value: the keychain item of the head, held in the memory of the process: locked, it answers an error, never no
// head; writes counts every head written, and onWrite runs at each write, before the head is kept.
export class Anchor implements AnchorDoor {
    locked = false;
    unreadable = false;
    writes = 0;
    onWrite: (() => Promise<void>) | undefined;
    #head: Head = none;
    #kept = false;

    async read(_context: Context): Promise<readonly [Head, boolean]> {
        if (this.locked || this.unreadable) {
            throw unchecked.of('the keychain');
        }
        return await Promise.resolve([this.#head, this.#kept]);
    }

    async write(_context: Context, head: Head): Promise<void> {
        if (this.locked) {
            throw unchecked.of('the keychain');
        }
        await this.onWrite?.();
        this.#head = head;
        this.#kept = true;
        this.writes += 1;
    }

    // value: a head set by a proof, as a keychain rolled back or written by anything but this Mac's engine would hold.
    plant(head: Head): void {
        this.#head = head;
        this.#kept = true;
    }

    head(): readonly [Head, boolean] {
        return [this.#head, this.#kept];
    }
}

// value: the device brick of one Mac composed whole on fakes, holding the key it is handed.
export function composedWith(key: Key, families: () => readonly string[]): Device {
    return compose({
        anchor: new Anchor(),
        clock,
        families,
        key,
        presence: new Presence(),
        shelf: inProcess(),
    });
}

// value: the device brick of one Mac composed whole on fakes, for a proof of a neighbour: a key of its own, a book on
// a shelf of its own, an owner who accepts every ask, and its key's public line.
export async function composed(
    context: Context,
    families: () => readonly string[],
): Promise<readonly [Device, string]> {
    const key = new Key();
    return [composedWith(key, families), await key.public(context)];
}
