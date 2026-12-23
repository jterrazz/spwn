import { createHash } from 'node:crypto';

import { marshal } from '../../../../kernel/call/json.ts';
import type { Node } from '../../../../kernel/schema/schema.ts';

function sha256(bytes: string | Uint8Array): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

// value: the digest of a plugin's file and of each file it takes from the store, in the order it declares them.
export function source(raw: Uint8Array, files: readonly Uint8Array[]): string {
    return sha256(marshal({ Manifest: sha256(raw), Files: files.map((file) => sha256(file)) }));
}

// value: the words of a plugin a person reads and nothing runs, by the key that holds them: only those, each by its
// place, so a field a later API adds is none of them.
const words = ['summary', 'title'];
const worded: ReadonlyMap<string, readonly string[]> = new Map([
    ['checks', ['fix', 'summary']],
    ['settings', ['summary']],
    ['skills', ['summary']],
]);

// value: what a place of a document holds as it is written, its form before it, but the keys named.
function written(node: Node, but: readonly string[], below?: typeof worded): unknown {
    const held = node.items.map((item, at) => {
        const key = node.keys[at]?.text;
        return key === undefined ? written(item, but) : [key, written(item, below?.get(key) ?? [])];
    });
    const kept = held.filter((_, at) => !but.includes(node.keys[at]?.text ?? ''));
    return [node.form, node.text, ...kept];
}

// invariant: the digest of what a plugin does, which its words alone do not move: the tree its one reading was read
// from, in the order it is written, without those words, and each file it takes, by its own sum.
export function runs(root: Node, files: readonly Uint8Array[]): string {
    const does = JSON.stringify(written(root, words, worded));
    return sha256(marshal({ Does: does, Files: files.map((file) => sha256(file)) }));
}
