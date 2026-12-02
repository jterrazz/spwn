import { fold, items, keys, twice } from '../json.ts';

const kelvin = String.fromCodePoint(0x21_2a);
const longS = String.fromCodePoint(0x01_7f);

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
});
