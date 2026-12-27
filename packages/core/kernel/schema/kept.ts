import { mapping, Node, nothing, number, sequence, text, yesNo } from './node.ts';
import { largest } from './tree.ts';

// value: the characters JSON and YAML read alike inside quotes: a control, a line separator or half a pair is read by
// YAML's own rules.
const alike =
    /^[\u{20}-\u{7E}\u{A0}-\u{2027}\u{202A}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]*$/u;
const half = String.raw`\ud`;

// value: the longest key and the deepest nesting read here, both far under what YAML bounds.
const longest = 256;
const deepest = 64;

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

class UnlikeError extends Error {
    override readonly name = 'UnlikeError';
}

function grown(value: unknown, depth: number): Node {
    if (depth > deepest) {
        throw new UnlikeError();
    }
    if (value === null) {
        return new Node(nothing, 1, 1, 'null');
    }
    if (typeof value === 'string') {
        return new Node(text, 1, 1, value);
    }
    if (typeof value !== 'object') {
        return new Node(typeof value === 'number' ? number : yesNo, 1, 1, JSON.stringify(value));
    }
    const node = new Node(Array.isArray(value) ? sequence : mapping, 1, 1);
    for (const [key, held] of Object.entries(value)) {
        if (key.length > longest) {
            throw new UnlikeError();
        }
        if (node.form === mapping) {
            node.keys.push(new Node(text, 1, 1, key));
        }
        node.items.push(grown(held, depth + 1));
    }
    return node;
}

// value: the tree of a document that is, letter for letter, the JSON a program writes, its places left out; undefined
// for any other, which the reader of YAML reads, or refuses, whole.
export function treeAsWritten(raw: Uint8Array): Node | undefined {
    if (raw.byteLength > largest) {
        return undefined;
    }
    try {
        const said = decoder.decode(raw);
        if (!alike.test(said) || said.includes(half)) {
            return undefined;
        }
        const value: unknown = JSON.parse(said);
        return JSON.stringify(value) === said ? grown(value, 0) : undefined;
    } catch {
        return undefined;
    }
}
