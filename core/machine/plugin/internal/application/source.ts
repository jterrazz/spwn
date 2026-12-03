import { createHash } from 'node:crypto';

import { marshal } from '../../../../kernel/call/json.ts';

function sha256(bytes: string | Uint8Array): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

// value: the digest of a plugin's file and of each file it takes from the store, in the order it declares them.
export function source(raw: Uint8Array, files: readonly Uint8Array[]): string {
    return sha256(marshal({ Manifest: sha256(raw), Files: files.map((file) => sha256(file)) }));
}

// value: the digest of the body a script fetched, the very text that runs.
export function bodyOf(body: string): string {
    return sha256(body);
}
