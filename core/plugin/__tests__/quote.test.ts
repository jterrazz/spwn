import { quoted } from '../quote.ts';

// value: what strconv.Quote, the verb `%q`, answered of "a<character>b" at go 1.27.3, the middle of it, by the code
// point of the character; a character it writes as it is has the character itself as its middle.
const oracle: readonly (readonly [number, string])[] = [
    [0x01, String.raw`\x01`],
    [0x07, String.raw`\a`],
    [0x08, String.raw`\b`],
    [0x09, String.raw`\t`],
    [0x0a, String.raw`\n`],
    [0x0b, String.raw`\v`],
    [0x0c, String.raw`\f`],
    [0x0d, String.raw`\r`],
    [0x1b, String.raw`\x1b`],
    [0x22, String.raw`\"`],
    [0x27, "'"],
    [0x5c, String.raw`\\`],
    [0x60, '`'],
    [0x7f, String.raw`\x7f`],
    [0x80, String.raw`\u0080`],
    [0x9f, String.raw`\u009f`],
    [0xa0, String.raw` `],
    [0xad, String.raw`­`],
    [0xe9, 'é'],
    [0x301, '́'],
    [0x378, String.raw`͸`],
    [0x1680, String.raw` `],
    [0x2000, String.raw` `],
    [0x200b, String.raw`​`],
    [0x2028, String.raw` `],
    [0x2029, String.raw` `],
    [0x2065, String.raw`⁥`],
    [0x3000, String.raw`　`],
    [0x65e5, '日'],
    [0xe000, String.raw``],
    [0xfeff, String.raw`﻿`],
    [0xfffd, '�'],
    [0xffff, String.raw`￿`],
    [0x1d7ce, '\u{1d7ce}'],
    [0x1f600, '\u{1f600}'],
    [0xe0001, String.raw`\U000e0001`],
    [0x10ffff, String.raw`\U0010ffff`],
];

describe('quote', () => {
    test('a text is quoted as Go quotes it with %q, character by character', () => {
        // Given - a character of each kind Go distinguishes, inside two letters
        const texts = oracle.map(([point]) => `a${String.fromCodePoint(point)}b`);

        // Then - each is written as Go writes it, and a lone surrogate, which Go holds as U+FFFD, is that character
        expect(texts.map((one) => quoted(one))).toStrictEqual(
            oracle.map(([, middle]) => `"a${middle}b"`),
        );
        expect([quoted(''), quoted('a\ud800b')]).toStrictEqual(['""', '"a�b"']);
    });
});
