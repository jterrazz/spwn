import { createHash } from 'node:crypto';

import { marshal } from '../../../../kernel/call/json.ts';
import type { Manifest } from '../../../../plugin/manifest.ts';

function sha256(bytes: string | Uint8Array): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

// value: the digest of a plugin's file and of each file it takes from the store, in the order it declares them.
export function source(raw: Uint8Array, files: readonly Uint8Array[]): string {
    return sha256(marshal({ Manifest: sha256(raw), Files: files.map((file) => sha256(file)) }));
}

// invariant: the digest of what a plugin does, which its words alone do not move: its document as the one reading of it
// gives it, without the sentence and the title a person reads, and each file it takes. Only those two are left out, by
// name: a field a later API adds counts, and so does the order of what is written.
export function runs(manifest: Manifest, files: readonly Uint8Array[]): string {
    const { summary: _summary, title: _title, ...does } = manifest;
    return sha256(marshal({ Does: JSON.stringify(does), Files: files.map((file) => sha256(file)) }));
}
