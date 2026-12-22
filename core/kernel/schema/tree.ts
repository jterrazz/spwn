import { composerOf, decode } from './composer.ts';
import type { Yaml } from './composer.ts';
import { mapping, Node, nothing, sequence, text } from './node.ts';
import { passed } from './reading.ts';
import type { Reading } from './reading.ts';
import { formOf } from './resolve.ts';
import { joined } from './shape.ts';

// value: the most bytes a document holds: a file a person or the engine writes is a few kilobytes, and a reading
// stays linear in what it is handed up to this bound.
export const largest = 4 * 1024 * 1024;

const encoder = new TextEncoder();

// value: the bytes of what is handed to a reading, or nothing when they are more than the bound.
function bytesOf(raw: string | Uint8Array): Uint8Array | undefined {
    if (raw.length > largest) {
        return undefined;
    }
    const bytes = typeof raw === 'string' ? encoder.encode(raw) : raw;
    return bytes.byteLength > largest ? undefined : bytes;
}

function keyProblem(key: Yaml): string {
    if (key.kind !== 'scalar') {
        return 'a key is a plain word, never a list or a map';
    }
    return key.tag === '!!merge'
        ? 'a merge key (`<<`) is not read: write the keys where they are used'
        : '';
}

// value: what is done with a key written twice: it is refused and its second writing is left out, or both writings are
// kept in the order they are written.
type Twice = 'keep' | 'refuse';

type Grower = { readonly reading: Reading; readonly twice: Twice };

function keyed(n: Node, y: Yaml, path: string, grower: Grower): void {
    const { reading, twice } = grower;
    const first = new Map<string, Node>();
    for (let i = 0; i + 1 < y.content.length; i += 2) {
        const [key, held] = [y.content[i], y.content[i + 1]];
        if (key === undefined || held === undefined) {
            return;
        }
        const problem = keyProblem(key);
        const written = first.get(key.value);
        const again = problem === '' && written !== undefined && twice === 'refuse';
        if (again && passed(reading)) {
            continue;
        }
        const at = new Node(text, key.line, key.column, key.value);
        const here = joined(path, key.value);
        if (problem !== '') {
            reading.refuse(at, path, 'strict', problem);
        } else if (written === undefined || twice === 'keep') {
            first.set(key.value, written ?? at);
            n.keys.push(at);
            n.items.push(grown(held, here, grower));
        } else {
            const line = String(written.line);
            const says = `\`${here}\` is written twice, the first time at line ${line}`;
            reading.refuse(at, here, 'strict', says);
        }
    }
}

function scalarOf(y: Yaml): Node {
    return new Node(formOf(y.tag), y.line, y.column, y.value);
}

function grown(y: Yaml, path: string, grower: Grower): Node {
    const { reading } = grower;
    const n = y.kind === 'scalar' ? scalarOf(y) : new Node(nothing, y.line, y.column);
    if (y.anchor !== '') {
        const says = `an anchor (\`&${y.anchor}\`) is not read: write the value where it is used`;
        reading.refuse(n, path, 'strict', says);
    }
    if (y.kind === 'alias') {
        const says = `an alias (\`*${y.value}\`) is not read: write the value where it is used`;
        reading.refuse(n, path, 'strict', says);
    } else if (y.kind === 'sequence') {
        n.form = sequence;
        for (const [i, item] of y.content.entries()) {
            n.items.push(grown(item, `${path}[${String(i)}]`, grower));
        }
    } else if (y.kind === 'mapping') {
        n.form = mapping;
        keyed(n, y, path, grower);
    }
    return n;
}

const located = /^yaml: line (?<line>\d+): (?<says>.*)$/u;

function unreadable(message: string, reading: Reading): void {
    const found = located.exec(message)?.groups;
    const line = found?.line === undefined ? 1 : Number(found.line);
    const says = found?.says ?? message.replace(/^yaml: /u, '');
    reading.refuse(new Node(nothing, line, 1), '', 'unreadable', `it is not YAML: ${says}`);
}

// invariant: a document is read strictly: one document a file, no anchor, no alias, no merge key, no key written
// twice, every key a plain word. What is refused here is refused before any schema reads the tree. The keeping
// reading, for a caller that rewrites a document as the oracle's yaml.Node holds it, keeps both writings of a key
// and hands a reading it never lists.
function read(raw: string | Uint8Array, reading: Reading, twice: Twice): Node | null {
    const bytes = bytesOf(raw);
    if (bytes === undefined) {
        const says = `it is not read: it holds more than ${String(largest)} bytes`;
        reading.refuse(null, '', 'unreadable', says);
        return null;
    }
    const composer = composerOf(bytes);
    const document = decode(composer);
    if (document.kind === 'failed') {
        unreadable(document.message, reading);
        return null;
    }
    const [root] = document.kind === 'node' ? document.node.content : [];
    if (root === undefined) {
        reading.refuse(null, '', 'unreadable', 'it is empty');
        return null;
    }
    const second = decode(composer);
    if (second.kind !== 'end') {
        const at = second.kind === 'node' ? second.node : { column: 1, line: 1 };
        const says = 'it holds a second document: a file is one document';
        reading.refuse(new Node(nothing, at.line, at.column), '', 'strict', says);
    }
    return grown(root, '', { reading, twice });
}

export function tree(raw: string | Uint8Array, reading: Reading): Node | null {
    return read(raw, reading, 'refuse');
}

export function treeKept(raw: string | Uint8Array, reading: Reading): Node | null {
    return read(raw, reading, 'keep');
}
