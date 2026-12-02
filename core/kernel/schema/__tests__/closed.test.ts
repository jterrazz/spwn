import { variantsOf } from '../schema.ts';

const boiled = { toJSON: () => ({ way: 'boil' }) };
const fried = { toJSON: () => ({ way: 'boil' }) };
const strayed = {};
const blank = { toJSON: () => ({ way: '' }) };

describe('closed', () => {
    test('testAVariantIsTheWordItWrites', () => {
        // Given - a list of one variant, which writes its word under the key
        const list = variantsOf('way', 'way', boiled);

        // Then - its word is the one its own JSON writes
        expect([list.variants.length, list.variants[0]?.word, list.type]).toStrictEqual([
            1,
            'boil',
            'way',
        ]);
    });

    test.each([
        ['no word', [strayed]],
        ['an empty word', [blank]],
        ['a word twice', [boiled, fried]],
    ])('testAVariantIsTheWordItWrites: %s', (_does, variants) => {
        // Given - variants that write no word, an empty one, or the word of another

        // Then - the list is refused when it is declared
        expect(() => variantsOf('way', 'way', ...variants)).toThrow('schema: ');
    });
});
