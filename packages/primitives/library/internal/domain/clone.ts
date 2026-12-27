import { unreadable } from '../../contract/modes.ts';
import { clean } from './filesystem.ts';

// invariant: a clone the owner keeps is named by an absolute path of this Mac at its shortest: no `.` or `..` step, no
// `/` doubled or after it, never `/` alone, and no control character; anything else is refused before git runs.
export function cloned(path: string): string {
    let control = false;
    for (let at = 0; at < path.length; at += 1) {
        const code = path.codePointAt(at) ?? 0;
        control ||= code < 0x20 || code === 0x7f;
    }
    if (!path.startsWith('/') || path === '/' || clean(path) !== path || control) {
        throw unreadable.of(`${path}: a clone is named by an absolute path at its shortest`);
    }
    return path;
}

// value: the words that say how a clone the record names is laid again where it was.
export function relaid(address: string, path: string): string {
    return `${path}: lay it again with \`git clone ${address === '' ? '<its address>' : address} ${path}\``;
}
