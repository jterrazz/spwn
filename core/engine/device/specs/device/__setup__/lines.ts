import { randomBytes } from 'node:crypto';
import type { KeyObject } from 'node:crypto';

const encoder = new TextEncoder();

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

const armor = 'OPENSSH PRIVATE KEY';

// value: the start of a private key file, which a device must never hand over and no failure may repeat.
export const privateKey = `-----BEGIN ${armor}-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmU=\n-----END ${armor}-----`;

// value: the public key line of a new ssh key, as a phone or a terminal writes it, with a comment.
export function device(): string {
    const blob = joined(field(encoder.encode('ssh-ed25519')), field(randomBytes(32)));
    return `ssh-ed25519 ${base64(blob)} owner@phone`;
}
