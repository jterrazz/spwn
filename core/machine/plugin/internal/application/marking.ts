import { createHash } from 'node:crypto';

import { marks, markWords } from '../domain/filed.ts';
import type { Kind } from '../domain/filed.ts';

export function sha(text: string | Uint8Array): string {
    return createHash('sha256').update(text).digest('hex');
}

// value: the path of a mark from `$HOME`, named by the sha256 of what it marks, never by a path.
export function markAt(kind: Kind, plugin: string, rel: string): string {
    return `${marks}/${sha(markWords(kind, plugin, rel)).slice(0, 32)}`;
}
