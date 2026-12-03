import { composerOf, decode } from './composer.ts';
import type { Yaml } from './composer.ts';
import { Reading } from './reading.ts';
import { numberOf } from './resolve.ts';
import { timeOf } from './time.ts';
import { tree } from './tree.ts';

// value: a document as plain values, as go-yaml decodes one into an empty interface: nothing, a yes or no, a text, an
// integer held whole, a float, a list, or a map of text keys; a time is the text Go's JSON writes it as.
export type Plain =
    | bigint
    | boolean
    | null
    | number
    | ReadonlyMap<string, Plain>
    | readonly Plain[]
    | string;

// value: where a key sits, and what a key that is nothing does there: `below` the document's own map, `leaving` it out
// with its value in the document's own map as go-yaml does, or `refusing` it as an error there.
export type Top = 'below' | 'leaving' | 'refusing';

const encoder = new TextEncoder();

// invariant: a scalar carries no tag of its own writing: go-yaml reads `!!binary`, `!!float`, `!!int`, `!!null` and the
// rest by rules this port does not carry, so every one is refused, whatever it tags.
function untagged(y: Yaml, path: string): void {
    if (y.explicit) {
        throw new Error(
            `\`${path}\` is tagged \`${y.tag}\`: a scalar is read as it is written, with no tag`,
        );
    }
}

function scalarOf(y: Yaml, path: string): Plain {
    untagged(y, path);
    switch (y.tag) {
        case '!!null': {
            return null;
        }
        case '!!bool': {
            const lowered = y.value.toLowerCase();
            if (lowered === 'true' || lowered === 'false') {
                return lowered === 'true';
            }
            throw new Error(
                `\`${path}\` is a yes or no written \`${y.value}\`, which is neither true nor false`,
            );
        }
        case '!!int':
        case '!!float': {
            const held = numberOf(y.value);
            if (held === null) {
                throw new Error(
                    `\`${path}\` is a number written \`${y.value}\`, which is no number`,
                );
            }
            return held;
        }
        case '!!timestamp': {
            const time = timeOf(y.value);
            if (time === null) {
                throw new Error(`\`${path}\` is a time written \`${y.value}\`, which is no time`);
            }
            return time;
        }
        default: {
            return (y.plain ? timeOf(y.value) : null) ?? y.value;
        }
    }
}

// value: whether go-yaml takes a scalar for a text, which a plain one that reads as a time is not.
function isText(y: Yaml): boolean {
    return y.tag === '!!str' && !(y.plain && timeOf(y.value) !== null);
}

// invariant: a key is read as go-yaml reads it, then written as Go's JSON writes it. In the document's own map, a
// `map[string]any`, a key is the words it is written with, and a key that is nothing is left out with its value. In a
// map below it, every key a text holds its words; once one is not, the map is `map[any]any`, where a text stays its
// words, an integer is written as its number, and any other key is no name of a JSON object, an error.
function keyOf(y: Yaml, top: Top, texts: boolean, path: string): string | undefined {
    untagged(y, path);
    if (top !== 'below') {
        if (y.tag === '!!null' && top === 'refusing') {
            throw new Error(
                `\`${path === '' ? y.value : path}\` is a key that is nothing: go-yaml leaves it out with its value, and a document that loses a line unread is refused`,
            );
        }
        return y.tag === '!!null' ? undefined : y.value;
    }
    if (texts || isText(y)) {
        return y.value;
    }
    const time = y.plain ? timeOf(y.value) : null;
    if (time !== null) {
        return time;
    }
    const number = y.tag === '!!int' ? numberOf(y.value) : null;
    if (typeof number !== 'bigint') {
        throw new TypeError(
            `\`${path}\` holds the key \`${y.value}\`, which is no text and no integer: no name of a JSON object`,
        );
    }
    return String(number);
}

function mapOf(y: Yaml, path: string, top: Top): ReadonlyMap<string, Plain> {
    const keys = y.content.filter((_one, at) => at % 2 === 0);
    const texts = keys.every((key) => isText(key) || key.tag === '!!merge');
    const held = new Map<string, Plain>();
    for (let at = 0; at + 1 < y.content.length; at += 2) {
        const [key, value] = [y.content[at], y.content[at + 1]];
        const named = key === undefined ? undefined : keyOf(key, top, texts, path);
        if (named !== undefined && value !== undefined) {
            held.set(named, plainOf(value, path === '' ? named : `${path}.${named}`, 'below'));
        }
    }
    return held;
}

function plainOf(y: Yaml, path: string, top: Top): Plain {
    if (y.kind === 'mapping') {
        return mapOf(y, path, top);
    }
    if (y.kind === 'sequence') {
        return y.content.map((item, at) => plainOf(item, `${path}[${String(at)}]`, 'below'));
    }
    return scalarOf(y, path);
}

// invariant: a document is read strictly, as the syntax tree reads every file, then each place is the plain value
// go-yaml's decoder makes of it: what the tree refuses is an error with every refusal, each by its line and column,
// a scalar no document of JSON can hold is an error that names its place, and a text that holds no document is
// nothing, as go-yaml decodes it.
export function plain(raw: string | Uint8Array, top: Top = 'leaving'): Plain {
    const reading = new Reading({ file: '', head: '', retired: [], see: '' });
    const root = tree(raw, reading);
    const refusals = reading.sorted();
    if (root === null && refusals.length === 1 && refusals.list[0]?.says === 'it is empty') {
        return null;
    }
    if (root === null || refusals.length > 0) {
        throw new Error(refusals.sentences().join('\n'));
    }
    const decoded = decode(composerOf(typeof raw === 'string' ? encoder.encode(raw) : raw));
    const [document] = decoded.kind === 'node' ? decoded.node.content : [];
    return document === undefined ? null : plainOf(document, '', top);
}
