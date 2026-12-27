import { createHash } from 'node:crypto';

// value: the order of Go's strings, by their UTF-8 bytes.
export function compared(a: string, b: string): number {
    return Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

// value: the digest of a Machinefile as its chain resolves it, key by key in the order of their names: what a bare
// build compares to the digest an image was built from.
export function digest(resolved: ReadonlyMap<string, string>): string {
    const sum = createHash('sha256');
    for (const name of [...resolved.keys()].toSorted(compared)) {
        sum.update(name);
        sum.update(new Uint8Array([0]));
        sum.update(resolved.get(name) ?? '');
        sum.update(new Uint8Array([0]));
    }
    return `sha256:${sum.digest('hex')}`;
}
