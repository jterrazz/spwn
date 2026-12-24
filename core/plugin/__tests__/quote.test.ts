import { quoted } from '../quote.ts';

const slash = String.fromCodePoint(0x5c);

// value: what strconv.Quote, the verb `%q`, answered of "a<character>b" at go 1.27.3, by the code point of the
// character: what follows the backslash in its answer, or `=` where it wrote the character as it is.
const written: readonly (readonly [number, string])[] = [
    [0x01, 'x01'],
    [0x07, 'a'],
    [0x08, 'b'],
    [0x09, 't'],
    [0x0a, 'n'],
    [0x0b, 'v'],
    [0x0c, 'f'],
    [0x0d, 'r'],
    [0x1b, 'x1b'],
    [0x22, '"'],
    [0x27, '='],
    [0x5c, slash],
    [0x60, '='],
    [0x7f, 'x7f'],
    [0x80, 'u0080'],
    [0x9f, 'u009f'],
    [0xa0, 'u00a0'],
    [0xad, 'u00ad'],
    [0xe9, '='],
    [0x3_01, '='],
    [0x3_78, 'u0378'],
    [0x16_80, 'u1680'],
    [0x20_00, 'u2000'],
    [0x20_0b, 'u200b'],
    [0x20_28, 'u2028'],
    [0x20_29, 'u2029'],
    [0x20_65, 'u2065'],
    [0x30_00, 'u3000'],
    [0x65_e5, '='],
    [0xe0_00, 'ue000'],
    [0xfe_ff, 'ufeff'],
    [0xff_fd, '='],
    [0xff_ff, 'uffff'],
    [0x1_d7_ce, '='],
    [0x1_f6_00, '='],
    [0xe_00_01, 'U000e0001'],
    [0x10_ff_ff, 'U0010ffff'],
];

describe('quote', () => {
    test('a text is quoted as Go quotes it with %q, character by character', () => {
        // Given - a character of each kind Go distinguishes, inside two letters, and what Go wrote of each
        const texts = written.map(([point]) => `a${String.fromCodePoint(point)}b`);
        const wanted = written.map(([point, after]) => {
            const written = after === '=' ? String.fromCodePoint(point) : `${slash}${after}`;
            return `"a${written}b"`;
        });

        // Then - each is written as Go writes it, and a lone surrogate, which Go holds as U+FFFD, is that character
        expect(texts.map((one) => quoted(one))).toStrictEqual(wanted);
        expect([quoted(''), quoted(`a${String.fromCodePoint(0xd8_00)}b`)]).toStrictEqual([
            '""',
            `"a${String.fromCodePoint(0xff_fd)}b"`,
        ]);
    });
});
