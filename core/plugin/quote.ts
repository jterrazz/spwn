const named: Readonly<Record<string, string>> = {
    '\u0007': String.raw`\a`,
    '\b': String.raw`\b`,
    '\t': String.raw`\t`,
    '\n': String.raw`\n`,
    '\v': String.raw`\v`,
    '\f': String.raw`\f`,
    '\r': String.raw`\r`,
    '"': String.raw`\"`,
    '\\': String.raw`\\`,
};

// value: a character Go's `unicode.IsPrint` writes as it is: a letter, a mark, a number, a punctuation, a symbol, and
// the space of ASCII alone.
const printable = /^[\p{L}\p{M}\p{N}\p{P}\p{S} ]$/u;

function hexed(point: number, digits: number): string {
    return point.toString(16).padStart(digits, '0');
}

function escaped(point: number): string {
    if (point < 0x20 || point === 0x7f) {
        return String.raw`\x${hexed(point, 2)}`;
    }
    return point < 0x1_00_00 ? String.raw`\u${hexed(point, 4)}` : String.raw`\U${hexed(point, 8)}`;
}

// invariant: a character is written as `%q` writes it, a lone surrogate being the U+FFFD Go holds in its place.
function one(character: string): string {
    const point = character.codePointAt(0) ?? 0;
    if (point >= 0xd8_00 && point <= 0xdf_ff) {
        return String.fromCodePoint(0xff_fd);
    }
    return named[character] ?? (printable.test(character) ? character : escaped(point));
}

export function quoted(text: string): string {
    return `"${Array.from(text, one).join('')}"`;
}
