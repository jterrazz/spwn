import { mapping, Node, nothing, number, sequence, text, yesNo } from './node.ts';
import type { Described } from './object.ts';
import { always } from './shape.ts';
import type { Shape } from './shape.ts';
import { fitting } from './spelled.ts';

// value: a seeded draw, the same numbers for the same seed on any machine: Go's PCG stream is not reproduced, only
// its promise, one seed one document.
export class Random {
    state: number;

    constructor(seed: number) {
        this.state = (seed * 0x9e_37_79_b9 + 0x5b_e7) >>> 0;
    }

    intN(count: number): number {
        this.state = (this.state + 0x6d_2b_79_f5) >>> 0;
        let mixed = this.state;
        mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296) * count);
    }
}

function word(at: string): Node {
    return new Node(text, 0, 0, at);
}

class Generator {
    readonly random: Random;

    constructor(random: Random) {
        this.random = random;
    }

    node(shape: Shape, variant: number): Node {
        switch (shape.form) {
            case 'text': {
                return word(
                    fitting(
                        shape.limits.map((one) => one.pattern).filter((one) => one !== ''),
                        variant,
                    ),
                );
            }
            case 'yes-or-no': {
                return new Node(yesNo, 0, 0, ['true', 'false'][this.random.intN(2)]);
            }
            case 'number': {
                return new Node(number, 0, 0, String(variant + 1));
            }
            case 'word': {
                return word(shape.words[variant % shape.words.length]?.value ?? '');
            }
            case 'list': {
                return this.list(shape);
            }
            case 'object': {
                return this.object(shape);
            }
            default: {
                throw new TypeError(`schema: no document is generated of the form ${shape.form}`);
            }
        }
    }

    list(shape: Shape): Node {
        const least = Math.max(0, ...shape.limits.map((one) => one.min));
        const unique = shape.limits.some((one) => one.rule === 'twice');
        let count = Math.max(least, this.random.intN(3));
        if (unique && shape.of?.form === 'word') {
            count = Math.min(count, shape.of.words.length);
        }
        const n = new Node(sequence, 0, 0);
        const start = this.random.intN(8);
        for (let i = 0; i < count && shape.of !== null; i++) {
            n.items.push(this.node(shape.of, start + i));
        }
        return n;
    }

    object(shape: Shape): Node {
        const n = new Node(mapping, 0, 0);
        const chosen = new Map(
            shape.groups.map((group) => [
                group.id,
                group.arms[this.random.intN(group.arms.length)],
            ]),
        );
        for (const field of shape.fields) {
            if (field.group !== '' && chosen.get(field.group) !== field.key) {
                continue;
            }
            if (field.presence !== always && field.group === '' && this.random.intN(4) === 0) {
                continue;
            }
            n.keys.push(word(field.key));
            n.items.push(this.node(field.shape, this.random.intN(8)));
        }
        return n;
    }
}

// invariant: a generated document is a tree the description allows, chosen by its seed alone: every required key,
// each optional key or not, one arm of each group, a word of each closed list, a text of each pattern. A rule across
// keys is not read here: whoever needs a document a rule accepts filters by the reading.
export function generate(d: Described, seed: number): Node {
    const root = new Generator(new Random(seed)).node(d.describe(), 0);
    if (root.form === mapping) {
        root.keys.unshift(word('kind'));
        root.items.unshift(word(d.named()));
    }
    return root;
}

export function generator(seed: number): {
    readonly node: (shape: Shape, variant: number) => Node;
} {
    const made = new Generator(new Random(seed));
    return { node: (shape, variant) => made.node(shape, variant) };
}

const plain = /^[a-z][a-z0-9_-]*$/u;
const plainWords = new Set(['false', 'n', 'no', 'null', 'off', 'on', 'true', 'y', 'yes']);

// invariant: a text is quoted as Go's `encoding/json` quotes it: `"` and `\` escaped, `\b`, `\f`, `\n`, `\r`, `\t`
// short, every other control character and `<`, `>`, `&`, U+2028 and U+2029 as `\u` and four hex digits.
export function quoted(written: string): string {
    let out = '"';
    for (const character of written) {
        const code = character.codePointAt(0) ?? 0;
        const short = {
            8: String.raw`\b`,
            9: String.raw`\t`,
            10: String.raw`\n`,
            12: String.raw`\f`,
            13: String.raw`\r`,
            34: String.raw`\"`,
            92: String.raw`\\`,
        }[code];
        if (short !== undefined) {
            out += short;
        } else if (
            code < 0x20 ||
            code === 0x3c ||
            code === 0x3e ||
            code === 0x26 ||
            code === 0x20_28 ||
            code === 0x20_29
        ) {
            out += `\\u${code.toString(16).padStart(4, '0')}`;
        } else if (code >= 0xd8_00 && code <= 0xdf_ff) {
            out += String.raw`\ufffd`;
        } else {
            out += character;
        }
    }
    return `${out}"`;
}

function keyed(key: Node): string {
    return plain.test(key.text) && !plainWords.has(key.text) ? key.text : quoted(key.text);
}

function scalar(n: Node): string {
    if (n.form === nothing) {
        return 'null';
    }
    return n.form === text ? quoted(n.text) : n.text;
}

function flat(n: Node): string {
    if (n.form === sequence) {
        return `[${n.items.map(flat).join(', ')}]`;
    }
    if (n.form === mapping) {
        return `{${n.items.map((item, i) => `${keyed(n.keys[i] ?? word(''))}: ${flat(item)}`).join(', ')}}`;
    }
    return scalar(n);
}

function block(lines: string[], n: Node, indent: string): void {
    for (const [i, item] of n.items.entries()) {
        const lead =
            n.form === sequence ? `${indent}- ` : `${indent}${keyed(n.keys[i] ?? word(''))}:`;
        const opens = (item.form === mapping || item.form === sequence) && item.items.length > 0;
        if (n.form === sequence && item.form === mapping && item.items.length > 0) {
            const inner: string[] = [];
            block(inner, item, `${indent}  `);
            lines.push(lead + inner.join('').slice(indent.length + 2));
        } else if (opens && n.form === sequence) {
            lines.push(`${lead}${flat(item)}\n`);
        } else if (opens) {
            lines.push(`${lead}\n`);
            block(lines, item, `${indent}    `);
        } else if (n.form === sequence) {
            lines.push(`${lead}${flat(item)}\n`);
        } else {
            lines.push(`${lead} ${flat(item)}\n`);
        }
    }
}

// invariant: a tree is printed one way: block keys in the order of the tree, four spaces a level, every text quoted,
// an empty list or map written flat; reading the print gives the same tree back.
export function print(n: Node): string {
    if ((n.form === mapping || n.form === sequence) && n.items.length > 0) {
        const lines: string[] = [];
        block(lines, n, '');
        return lines.join('');
    }
    return `${n.form === mapping || n.form === sequence ? flat(n) : scalar(n)}\n`;
}
