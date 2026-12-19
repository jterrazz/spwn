// value: a pattern as a tree, the few forms the patterns of a document use: a literal character, a class of ranges,
// any character, a sequence, a choice, a group, and a repeat with its bounds (`max` -1 for no bound).
type Pattern =
    | { readonly kind: 'any' }
    | { readonly kind: 'choice'; readonly of: readonly Pattern[] }
    | { readonly kind: 'class'; readonly ranges: readonly (readonly [number, number])[] }
    | { readonly kind: 'literal'; readonly code: number }
    | { readonly kind: 'none' }
    | { readonly kind: 'repeat'; readonly max: number; readonly min: number; readonly of: Pattern }
    | { readonly kind: 'sequence'; readonly of: readonly Pattern[] };

const classes: Record<string, readonly (readonly [number, number])[]> = {
    d: [[0x30, 0x39]],
    s: [
        [0x09, 0x0a],
        [0x0c, 0x0d],
        [0x20, 0x20],
    ],
    w: [
        [0x30, 0x39],
        [0x41, 0x5a],
        [0x5f, 0x5f],
        [0x61, 0x7a],
    ],
};

class Parser {
    readonly source: readonly string[];
    at: number;

    constructor(expression: string) {
        this.source = Array.from(expression);
        this.at = 0;
    }

    peek(): string {
        return this.source[this.at] ?? '';
    }

    next(): string {
        const character = this.peek();
        this.at++;
        return character;
    }

    choice(): Pattern {
        const of = [this.sequence()];
        while (this.peek() === '|') {
            this.next();
            of.push(this.sequence());
        }
        return of.length === 1 ? (of[0] ?? { kind: 'none' }) : { kind: 'choice', of };
    }

    sequence(): Pattern {
        const of: Pattern[] = [];
        while (this.at < this.source.length && this.peek() !== '|' && this.peek() !== ')') {
            of.push(this.repeated(this.atom()));
        }
        return { kind: 'sequence', of };
    }

    repeated(atom: Pattern): Pattern {
        const sign = this.peek();
        if (sign === '*' || sign === '+' || sign === '?') {
            this.next();
            return {
                kind: 'repeat',
                max: sign === '?' ? 1 : -1,
                min: sign === '+' ? 1 : 0,
                of: atom,
            };
        }
        if (sign !== '{') {
            return atom;
        }
        this.next();
        let bounds = '';
        while (this.peek() !== '}' && this.at < this.source.length) {
            bounds += this.next();
        }
        this.next();
        const [low = '0', high] = bounds.split(',');
        const max = high === undefined ? Number(low) : high === '' ? -1 : Number(high);
        return { kind: 'repeat', max, min: Number(low), of: atom };
    }

    escaped(): Pattern {
        const character = this.next();
        const known = classes[character];
        return known === undefined
            ? { code: character.codePointAt(0) ?? 0, kind: 'literal' }
            : { kind: 'class', ranges: known };
    }

    atom(): Pattern {
        const character = this.next();
        switch (character) {
            case '^':
            case '$': {
                return { kind: 'none' };
            }
            case '.': {
                return { kind: 'any' };
            }
            case '\\': {
                return this.escaped();
            }
            case '[': {
                return this.klass();
            }
            case '(': {
                if (this.source.slice(this.at, this.at + 2).join('') === '?:') {
                    this.at += 2;
                }
                const inside = this.choice();
                this.next();
                return inside;
            }
            default: {
                return { code: character.codePointAt(0) ?? 0, kind: 'literal' };
            }
        }
    }

    member(): readonly (readonly [number, number])[] {
        const character = this.next();
        if (character === '\\') {
            const escape = this.next();
            const code = escape.codePointAt(0) ?? 0;
            return classes[escape] ?? [[code, code]];
        }
        const low = character.codePointAt(0) ?? 0;
        if (this.peek() === '-' && this.source[this.at + 1] !== ']') {
            this.next();
            return [[low, this.next().codePointAt(0) ?? low]];
        }
        return [[low, low]];
    }

    klass(): Pattern {
        const ranges: (readonly [number, number])[] = [];
        while (this.peek() !== ']' && this.at < this.source.length) {
            ranges.push(...this.member());
        }
        this.next();
        return { kind: 'class', ranges: merged(ranges) };
    }
}

function merged(ranges: readonly (readonly [number, number])[]): (readonly [number, number])[] {
    const sorted = ranges.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
    const out: [number, number][] = [];
    for (const [low, high] of sorted) {
        const last = out.at(-1);
        if (last !== undefined && low <= last[1] + 1) {
            last[1] = Math.max(last[1], high);
        } else {
            out.push([low, high]);
        }
    }
    return out;
}

function times(count: number, each: () => string): string {
    return Array.from({ length: count }, each).join('');
}

// invariant: a text is spelled from a pattern as the oracle spells it: a class by its first range, moved by the
// variant; an open repeat as many times as the variant says, its body spelled plain; a bounded repeat its least, then
// once more when the variant is not the first; a choice by the variant.
function spell(pattern: Pattern, variant: number): string {
    switch (pattern.kind) {
        case 'literal': {
            return String.fromCodePoint(pattern.code);
        }
        case 'class': {
            const [low, high] = pattern.ranges[0] ?? [0x61, 0x61];
            return String.fromCodePoint(low + (variant % (high - low + 1)));
        }
        case 'any': {
            return String.fromCodePoint(0x61 + (variant % 26));
        }
        case 'sequence': {
            return pattern.of.map((one) => spell(one, variant)).join('');
        }
        case 'choice': {
            return spell(pattern.of[variant % pattern.of.length] ?? { kind: 'none' }, variant);
        }
        case 'repeat': {
            return repeat(pattern, variant);
        }
        default: {
            return '';
        }
    }
}

function repeat(pattern: Extract<Pattern, { kind: 'repeat' }>, variant: number): string {
    const least = times(pattern.min, () => spell(pattern.of, variant));
    if (pattern.max === -1) {
        return pattern.min === 0
            ? times(Math.min(variant, 10), () => spell(pattern.of, 0))
            : least + times(variant, () => spell(pattern.of, 0));
    }
    return pattern.max > pattern.min && variant > 0 ? least + spell(pattern.of, 0) : least;
}

// value: a text that every limit of a text allows: the shortest the pattern takes, made longer by the variant so
// that two variants are two texts.
export function fitting(patterns: readonly string[], variant: number): string {
    const [expression] = patterns;
    if (expression === undefined) {
        return `text${String(variant)}`;
    }
    const parsed = new Parser(expression).choice();
    const matcher = new RegExp(expression, 'u');
    for (let v = variant; v < variant + 16; v++) {
        const written = spell(parsed, v);
        if (written !== '' && matcher.test(written)) {
            return written;
        }
    }
    throw new TypeError(`schema: no text of the pattern ${expression} is found`);
}
