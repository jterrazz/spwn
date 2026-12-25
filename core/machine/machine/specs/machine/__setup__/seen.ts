import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';

export function there(at: string): ReturnType<typeof lstatSync> | undefined {
    try {
        return lstatSync(at);
    } catch {
        return undefined;
    }
}

export function summed(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
}

function bitsOf(at: string): string {
    return (lstatSync(at).mode % 0o1000).toString(8).padStart(3, '0');
}

// value: what a machine says of a file: its size, its bits of permission, and what changes when anything writes it.
export function seen(at: string): string {
    const { ctimeMs, ino, mtimeMs, size } = lstatSync(at);
    return `${String(size)} ${bitsOf(at)} ${[ino, mtimeMs, ctimeMs].join('_')}`;
}

// value: what the packer says of an archive: its size, its sum and its bits of permission.
export function told(at: string): string {
    const bytes = readFileSync(at);
    return `${String(bytes.length)} ${summed(bytes)} ${bitsOf(at)}`;
}

// value: a file as it is written in a machine: its bytes, then the letters of their sum.
export function signed(bytes: Uint8Array): Uint8Array {
    return Buffer.concat([bytes, Buffer.from(summed(bytes))]);
}
