import { failed } from '../../contract/errors.ts';

// value: an object's whole name: 40 digits of sha1, or 64 of sha256.
export const whole = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;

// value: the modes a tree of git holds, each the kind of object it names.
export const kinds: ReadonlyMap<string, 'blob' | 'commit' | 'tree'> = new Map([
    ['100644', 'blob'],
    ['100755', 'blob'],
    ['100664', 'blob'],
    ['120000', 'blob'],
    ['160000', 'commit'],
    ['40000', 'tree'],
]);

const decoder = new TextDecoder('utf-8', { fatal: true });

function texts(mode: Uint8Array, name: Uint8Array): readonly [string, string] {
    try {
        return [decoder.decode(mode), decoder.decode(name)];
    } catch {
        throw failed.of('git holds a tree entry whose mode or name is no text');
    }
}

function hex(bytes: Uint8Array): string {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// value: the tree a commit's bytes name on their first line, `tree <name>`, of the length of the commit's own name;
// empty when they name none.
export function treeOf(commit: Uint8Array, length: number): string {
    const line = new TextDecoder().decode(commit.subarray(0, 'tree \n'.length + length));
    const tree = /^tree (?<tree>[0-9a-f]+)\n$/u.exec(line)?.groups?.tree ?? '';
    return tree.length === length ? tree : '';
}

// invariant: a tree's bytes are entries one after another, each its mode in digits, a space, its name in UTF-8 up to a
// zero byte, then its object's name as `width` bytes; a mode git does not write, a name that is no text, empty or a
// path, or an entry cut short refuses the whole tree.
export function entriesOf(
    bytes: Uint8Array,
    width: number,
): readonly { readonly mode: string; readonly name: string; readonly object: string }[] {
    const entries = [];
    let at = 0;
    while (at < bytes.length) {
        const space = bytes.indexOf(0x20, at);
        const zero = space === -1 ? -1 : bytes.indexOf(0x00, space);
        if (zero === -1 || zero + 1 + width > bytes.length) {
            throw failed.of('git holds a tree cut short');
        }
        const [mode, name] = texts(bytes.subarray(at, space), bytes.subarray(space + 1, zero));
        if (
            !kinds.has(mode) ||
            name === '' ||
            name === '.' ||
            name === '..' ||
            name.includes('/')
        ) {
            throw failed.of(`git holds a tree entry of no mode or name it writes: ${mode}`);
        }
        entries.push({ mode, name, object: hex(bytes.subarray(zero + 1, zero + 1 + width)) });
        at = zero + 1 + width;
    }
    return entries;
}
