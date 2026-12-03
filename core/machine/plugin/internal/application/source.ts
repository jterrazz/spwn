import { createHash } from 'node:crypto';

import { marshal } from '../../../../kernel/call/json.ts';

function sha256(bytes: string | Uint8Array): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

// value: one file a plugin takes from the store: the path it names it by, and its bytes.
export type Taken = { readonly from: string; readonly bytes: Uint8Array };

// invariant: the identity of what the owner consented to: the digest of the bytes of the plugin's file, as a source
// of the Library holds it, and of the bytes of every file it takes from the store, each under the path that names
// it, in the order the file declares them. Nothing of the plugin is left out by a list of fields, since none is
// kept: a permission, a `requires`, a service, a field a later API adds, or a byte no reading keeps each changes it.
// A record keeps it, and a plugin whose digest is no longer its record's has changed at its source.
export function source(raw: Uint8Array, files: readonly Taken[]): string {
    return sha256(
        marshal({
            Manifest: sha256(raw),
            Files: files.map((file) => ({ From: file.from, Bytes: sha256(file.bytes) })),
        }),
    );
}

// value: the digest of the body a script fetched, the very text that runs.
export function bodyOf(body: string): string {
    return sha256(body);
}
