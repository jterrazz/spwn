import type { Reading } from './reading.ts';

// value: the most bytes a document holds: a file a person or the engine writes is a few kilobytes, and a reading
// stays linear in what it is handed up to this bound.
export const largest = 4 * 1024 * 1024;

// value: how deep a document nests, the oracle's own bound (go-yaml's `max_flow_level` and `max_indents`).
const deepest = 10_000;

const bom = String.fromCodePoint(0xfe_ff);

const breaks = new Set([0x85, 0x20_28, 0x20_29].map((code) => String.fromCodePoint(code)));

const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function utf8(raw: Uint8Array): string | undefined {
    try {
        return strict.decode(raw);
    } catch {
        return undefined;
    }
}

const allowedRanges = [
    [0x09, 0x0a],
    [0x0d, 0x0d],
    [0x20, 0x7e],
    [0x85, 0x85],
    [0xa0, 0xd7_ff],
    [0xe0_00, 0xff_fd],
    [0x1_00_00, 0x10_ff_ff],
] as const;

// invariant: a character is allowed as go-yaml's reader allows it: a tab, a line feed, a carriage return, printable
// ASCII, the next line, and the planes but the surrogates, `U+FFFE` and `U+FFFF`.
function printable(source: string): boolean {
    for (const character of source) {
        const value = character.codePointAt(0) ?? 0;
        if (!allowedRanges.some(([from, to]) => value >= from && value <= to)) {
            return false;
        }
    }
    return true;
}

function blankBefore(source: string, at: number): number {
    let back = at;
    while (back > 0 && ' \t'.includes(source[back - 1] ?? '')) {
        back--;
    }
    return back;
}

// value: where a quoted text that opens at an offset closes, its escapes and doubled quotes passed over; the end of
// the text when it never closes.
function closing(source: string, open: number): number {
    const quote = source[open];
    for (let i = open + 1; i < source.length; i++) {
        if (quote === '"' && source[i] === '\\') {
            i++;
        } else if (source[i] === quote && quote === "'" && source[i + 1] === "'") {
            i++;
        } else if (source[i] === quote) {
            return i;
        }
    }
    return source.length;
}

// value: whether a quote opens a quoted text: written where a token begins, at the start of a line or after an
// indicator or a bracket.
function opensQuote(source: string, at: number): boolean {
    const before = source[blankBefore(source, at) - 1] ?? '\n';
    return '\n\r:-?[{,'.includes(before);
}

function quoteAt(source: string, at: number): boolean {
    const character = source[at];
    return (character === '"' || character === "'") && opensQuote(source, at);
}

function commentAt(source: string, at: number): boolean {
    return source[at] === '#' && ' \t\n\r'.includes(source[at - 1] ?? '\n');
}

function deeper(depth: number, character: string): number {
    if ('[{'.includes(character)) {
        return depth + 1;
    }
    return ']}'.includes(character) ? Math.max(depth - 1, 0) : depth;
}

function skipBlanks(source: string, from: number): number {
    let after = from;
    while (' \t'.includes(source[after] ?? '\n') && after < source.length) {
        after++;
    }
    return after;
}

function startsToken(source: string, tab: number): boolean {
    const back = blankBefore(source, tab);
    const before = source[back - 1] ?? '\n';
    if (before === '\n' || before === '\r') {
        return true;
    }
    return (before === '-' || before === '?') && '\n\r \t'.includes(source[back - 2] ?? '\n');
}

function tokenAt(source: string, tab: number): boolean {
    const after = skipBlanks(source, tab);
    if ('\n\r#'.includes(source[after] ?? '\n') || after >= source.length) {
        return false;
    }
    return startsToken(source, tab);
}

// value: whether a tab outside brackets stands where go-yaml's scanner reads a token: at the start of a line, or
// after an indicator `-`, `?` or `:`, before a word that is no comment; go-yaml refuses it there, and the parser
// does not. A quoted text that spans lines outside brackets is refused here as well.
function tabbed(source: string): string {
    let depth = 0;
    for (let i = 0; i < source.length; i++) {
        const character = source[i] ?? '';
        if (quoteAt(source, i)) {
            const end = closing(source, i);
            if (depth === 0 && /[\n\r]/u.test(source.slice(i, end))) {
                return 'a quoted text that spans lines outside brackets is read otherwise by go-yaml';
            }
            i = end;
        } else if (commentAt(source, i)) {
            const end = source.indexOf('\n', i);
            i = end === -1 ? source.length : end;
        } else {
            depth = deeper(depth, character);
            if (character === '\t' && depth === 0 && tokenAt(source, i)) {
                return 'found character that cannot start any token';
            }
        }
    }
    return '';
}

function delta(unit: string): number {
    if (unit === '[' || unit === '{') {
        return 1;
    }
    return unit === ']' || unit === '}' ? -1 : 0;
}

// value: the deepest a text could nest by its brackets, each opening counted wherever it is written: a bound that
// errs high, never low.
function nested(source: string): number {
    let depth = 0;
    let most = 0;
    for (const unit of source) {
        depth = Math.max(depth + delta(unit), 0);
        most = Math.max(most, depth);
    }
    return most;
}

// invariant: the bytes are UTF-8, every character one the oracle's reader allows, the size and the nesting within
// their bounds: what fails here is refused before the text is parsed, so a parse never meets a hostile byte.
export function screened(raw: string | Uint8Array, reading: Reading): string | undefined {
    const size = typeof raw === 'string' ? raw.length : raw.byteLength;
    if (size > largest) {
        reading.refuse(
            null,
            '',
            'unreadable',
            `it is not read: it holds more than ${String(largest)} bytes`,
        );
        return undefined;
    }
    const decoded = typeof raw === 'string' ? raw : utf8(raw);
    if (decoded === undefined) {
        reading.refuse(null, '', 'unreadable', 'it is not YAML: it is not UTF-8');
        return undefined;
    }
    const source = decoded.startsWith(bom) ? decoded.slice(1) : decoded;
    const lexed = refusalOf(source);
    if (lexed !== '') {
        reading.refuse(null, '', 'unreadable', `it is not YAML: ${lexed}`);
        return undefined;
    }
    return source;
}

function refusalOf(source: string): string {
    if (!printable(source)) {
        return 'control characters are not allowed';
    }
    if ([...breaks].some((one) => source.includes(one))) {
        return 'it holds a line break of YAML 1.1 (U+0085, U+2028 or U+2029) unescaped';
    }
    const lexed = tabbed(source);
    if (lexed !== '') {
        return lexed;
    }
    return nested(source) > deepest ? `exceeded max depth of ${String(deepest)}` : '';
}
