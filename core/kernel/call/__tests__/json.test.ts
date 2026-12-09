import { fold, items, keys, marshal, quote, twice } from '../json.ts';

const kelvin = String.fromCodePoint(0x21_2a);
const longS = String.fromCodePoint(0x01_7f);
const backslash = String.fromCodePoint(0x5c);

function coded(hex: string): string {
    return `${backslash}u${hex}`;
}

describe('json', () => {
    test('a key Go folds into another by Unicode names the same input', () => {
        // Given - keys with the Kelvin sign and the long s, which Go's encoding/json folds into k and s
        const folded = [`${kelvin}IND`, `${longS}ORT`].map((key) => fold(key));

        // Then - each folds into its ASCII twin, and no other letter beyond ASCII does
        expect(folded).toStrictEqual(['kind', 'sort']);
        expect(fold('KİND')).not.toBe('kind');
    });

    test('a key that folds into a key before it is that key written twice', () => {
        // Given - an input written in ASCII, then again with the Kelvin sign or the long s
        const documents = [
            `{"kind":"keep","${kelvin}ind":"victim"}`,
            `{"sort":"keep","${longS}ort":"victim"}`,
            `{"kind":"keep","sort":"keep"}`,
        ];

        // Then - the second key is found written twice, where the oracle read it as the input, `victim`
        expect(documents.map((raw) => twice(keys(raw) ?? []))).toStrictEqual([
            `${kelvin}ind`,
            `${longS}ort`,
            undefined,
        ]);
    });

    test('the entries of a list are its own bytes, in their order, and a text that is no list has none', () => {
        // Given - a list of a text, an integer past what a float holds, a list and a document, and texts that are no list
        const raw = ' [ "a,]" , 12345678901234567890, [1, [2]], {"b": [3]} ] ';

        // Then - each entry is read as it is written, never read and written again
        expect([items(raw), items('[]'), items('{"a":1}'), items('nothing')]).toStrictEqual([
            ['"a,]"', '12345678901234567890', '[1, [2]]', '{"b": [3]}'],
            [],
            undefined,
            undefined,
        ]);
    });

    test('a text is quoted as Go quotes it, each letter Go escapes escaped alone and inside a plain text', () => {
        // Given - every letter Go's encoding/json writes other than itself, what it writes, and plain texts
        const short = (letter: string): string => `${backslash}${letter}`;
        const escapes: readonly (readonly [string, string, string])[] = [
            ['\b', short('b'), short('b')],
            ['\t', short('t'), short('t')],
            ['\n', short('n'), short('n')],
            ['\f', short('f'), short('f')],
            ['\r', short('r'), short('r')],
            ['"', short('"'), short('"')],
            [backslash, short(backslash), short(backslash)],
            [String.fromCodePoint(0), coded('0000'), coded('0000')],
            [String.fromCodePoint(0x1f), coded('001f'), coded('001f')],
            ['<', coded('003c'), '<'],
            ['>', coded('003e'), '>'],
            ['&', coded('0026'), '&'],
            [String.fromCodePoint(0x20_28), coded('2028'), coded('2028')],
            [String.fromCodePoint(0x20_29), coded('2029'), coded('2029')],
            [String.fromCodePoint(0xd8_00), coded('fffd'), coded('fffd')],
            [String.fromCodePoint(0xdc_00), coded('fffd'), coded('fffd')],
        ];

        // Then - each is escaped alone and between plain letters, `<`, `>` and `&` with HTML escaping on alone
        expect(
            escapes.map(([letter]) => [
                quote(letter),
                quote(`a${letter}b`),
                quote(`a${letter}b`, false),
            ]),
        ).toStrictEqual(
            escapes.map(([, html, plain]) => [`"${html}"`, `"a${html}b"`, `"a${plain}b"`]),
        );

        // Then - a text with none of them, a pair of surrogates and a delete among them, is written as it is
        const pair = String.fromCodePoint(0x1_f6_00);
        const plainText = `/home/a b/.local/state/spwn-next/engine.sock ${pair} é ${String.fromCodePoint(0x7f)}`;
        expect([quote(plainText), quote(plainText, false), quote('')]).toStrictEqual([
            `"${plainText}"`,
            `"${plainText}"`,
            '""',
        ]);
        expect(marshal({ open: true, since: '2026-12-08T21:00:00Z', socket: '/tmp/<s>' })).toBe(
            `{"open":true,"since":"2026-12-08T21:00:00Z","socket":"/tmp/${coded('003c')}s${coded('003e')}"}`,
        );
    });
});
