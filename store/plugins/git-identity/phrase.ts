import type { Cursor } from './cursor.ts';

// value: the one shape an encoded word of a name takes: `=?charset?B or Q?text?=`.
const encoded = /^=\?(?<charset>[^?\s]+)\?(?<kind>[BbQq])\?(?<text>[^?\s]*)\?=$/u;

// value: the bytes of an encoded word as text, by the charset it names: ISO 8859-1 gives each byte its own character,
// US-ASCII gives the replacement character to a byte past 127, and UTF-8 is read as it is; any other charset is
// undefined.
function textOf(charset: string, bytes: Uint8Array): string | undefined {
    const name = charset.toLowerCase();
    if (name === 'iso-8859-1') {
        return Buffer.from(bytes).toString('latin1');
    }
    if (name === 'us-ascii') {
        return String.fromCodePoint(...Array.from(bytes, (byte) => (byte < 0x80 ? byte : 0xff_fd)));
    }
    return /^utf-8$/u.test(name) ? new TextDecoder().decode(bytes) : undefined;
}

// invariant: the text of a Q word is its bytes: an underscore is a space, `=` and two hexadecimal digits one byte, and
// every other character itself; a word whose escape is cut or not hexadecimal is no encoded word.
function bytesOfQ(text: string): Uint8Array | undefined {
    const bytes: number[] = [];
    for (let at = 0; at < text.length; at += 1) {
        const character = text.charAt(at);
        if (character === '=') {
            const hex = text.slice(at + 1, at + 3);
            if (!/^[\da-fA-F]{2}$/u.test(hex)) {
                return undefined;
            }
            bytes.push(Number.parseInt(hex, 16));
            at += 2;
        } else {
            bytes.push(...(character === '_' ? [0x20] : new TextEncoder().encode(character)));
        }
    }
    return Uint8Array.from(bytes);
}

// invariant: a B word is base64 with its padding; text that is not is no encoded word.
function bytesOfB(text: string): Uint8Array | undefined {
    return /^(?:[A-Za-z\d+/]{4})*(?:[A-Za-z\d+/]{2}==|[A-Za-z\d+/]{3}=)?$/u.test(text)
        ? Uint8Array.from(Buffer.from(text, 'base64'))
        : undefined;
}

// value: an atom read as an encoded word: its text when it is one; itself with `false` when it is no encoded word;
// undefined when it names a charset that is none of those a name may be written in.
function decoded(atom: string): readonly [text: string, encoded: boolean] | undefined {
    const found = encoded.exec(atom);
    if (found === null) {
        return [atom, false];
    }
    const { charset = '', kind = '', text = '' } = found.groups ?? {};
    const bytes = kind.toLowerCase() === 'b' ? bytesOfB(text) : bytesOfQ(text);
    if (bytes === undefined) {
        return [atom, false];
    }
    const read = textOf(charset, bytes);
    return read === undefined ? undefined : [read, true];
}

// invariant: a phrase is the words of a display name, each a quoted string or an atom, set apart by white space and
// comments; two encoded words side by side are one word, and the words are joined by a single space. A word that
// names a charset no name is written in ends the phrase, and is dropped when a word came before it. A phrase of no
// word is undefined.
export function phrase(cursor: Cursor): string | undefined {
    const words: string[] = [];
    let before = false;
    while (true) {
        if (words.length > 0 && !cursor.blank()) {
            break;
        }
        cursor.space();
        if (cursor.done()) {
            break;
        }
        const quoted = cursor.peek() === '"';
        const word = quoted ? cursor.quoted() : cursor.atom(true);
        if (word === undefined) {
            break;
        }
        const read = quoted ? ([word, false] as const) : decoded(word);
        if (read === undefined) {
            break;
        }
        const [text, isEncoded] = read;
        if (before && isEncoded) {
            words[words.length - 1] += text;
        } else {
            words.push(text);
        }
        before = isEncoded;
    }
    return words.length === 0 ? undefined : words.join(' ');
}
