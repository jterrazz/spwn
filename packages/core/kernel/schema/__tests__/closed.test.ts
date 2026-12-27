import { openText, variantsOf, wordsOf } from '../schema.ts';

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

    test('testANamedTextIsClosedByItsWordsOrOpenToAny', () => {
        // Given - a named text of two words, and one that takes any word
        const closed = wordsOf('tone', 'low', 'high');
        const open = openText('name');

        // Then - the first lists its words and the second lists none and says so
        expect([closed.open, closed.type, closed.words, open.open, open.words]).toStrictEqual([
            false,
            'tone',
            ['low', 'high'],
            true,
            [],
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
