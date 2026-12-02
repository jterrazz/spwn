import { largest } from '../schema.ts';
import { recipes } from './__setup__/recipes.ts';

const steps = 'steps:\n    - boil: water\n';

function timed(raw: string | Uint8Array): readonly [number, readonly string[]] {
    const start = performance.now();
    const [, , refusals] = recipes.parse('hostile.yaml', raw);
    return [performance.now() - start, refusals.sentences()];
}

function sentences(raw: string | Uint8Array): readonly string[] {
    return recipes.parse('hostile.yaml', raw)[2].sentences();
}

// value: 400 kB of a document as a hostile writer shapes it, each a way a naive reading turns quadratic: one long
// text, one long key that is no key, many keys, many items, a JSON line of many keys, a deep nesting, many anchors.
const hostile = {
    'a long key that is no key': `kind: recipe\nname: soup\n${steps}${'a'.repeat(400_000)}: x\n`,
    'a long text': `kind: recipe\nname: ${'a'.repeat(400_000)}\n${steps}`,
    'a nesting as deep as the oracle reads': `kind: recipe\nname: soup\n${steps}note: ${'['.repeat(9990)}${'a'.repeat(380_000)}${']'.repeat(9990)}\n`,
    'many anchors': `kind: recipe\nname: soup\n${steps}tags: [${Array.from({ length: 40_000 }, (_, i) => `&a${String(i)} x`).join(', ')}]\n`,
    'many items': `kind: recipe\nname: soup\n${steps}tags: [${'x, '.repeat(130_000)}x]\n`,
    'many keys': `kind: recipe\nname: soup\n${steps}${Array.from({ length: 40_000 }, (_, i) => `k${String(i)}: x`).join('\n')}\n`,
    'many keys written twice': `kind: recipe\nname: soup\n${steps}${'twice: x\n'.repeat(45_000)}`,
    'one JSON line of many keys': `{"kind": "recipe", "name": "soup", "steps": [{"boil": "x"}], ${Array.from({ length: 30_000 }, (_, i) => `"k${String(i)}": "é😀"`).join(', ')}}`,
};

describe('hostile', () => {
    test.each(Object.entries(hostile))('a reading stays linear on 400 kB of %s', (_does, raw) => {
        // Given - 400 kB a hostile writer shaped, read once to warm, then timed
        timed(raw);
        const [took] = timed(raw);

        // Then - it is read whole under the bound
        expect(raw.length).toBeGreaterThan(300_000);
        expect(took).toBeLessThan(1500);
    });

    test('a key a plain object answers for is a key like any other, and touches no prototype', () => {
        // Given - the keys every JavaScript object answers for
        const said = sentences(
            `kind: recipe\nname: soup\n${steps}__proto__: {polluted: true}\nconstructor: x\ntoString: x\nhasOwnProperty: x\n`,
        );

        // Then - each is refused as no key, and no object of the program gained a key
        expect(said).toStrictEqual([
            '5:1: `__proto__` is no key of a recipe',
            '6:1: `constructor` is no key of a recipe',
            '7:1: `toString` is no key of a recipe',
            '8:1: `hasOwnProperty` is no key of a recipe',
        ]);
        expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false);
    });

    test('a key written in another case is another key, refused with the nearest one', () => {
        // Given - a name written twice, once in capitals
        const said = sentences(`kind: recipe\nname: soup\nNAME: stew\n${steps}`);

        // Then - the capitals are no key of a recipe, as the oracle reads them
        expect(said).toStrictEqual(['3:1: `NAME` is no key of a recipe']);
    });

    test.each([
        [
            'a NUL byte',
            `kind: recipe\nname: s\u0000p\n${steps}`,
            ['1:1: it is not YAML: control characters are not allowed'],
        ],
        [
            'an escape',
            `kind: recipe\nname: "\\x07"\n${steps}`,
            ['2:7: `name` is not lowercase letters'],
        ],
        [
            'a lone surrogate written as an escape',
            `kind: recipe\nname: "a\\ud800b"\n${steps}`,
            ['2:1: it is not YAML: found invalid Unicode character escape code'],
        ],
        [
            'a code past the last plane',
            `kind: recipe\nname: "a\\U00110000b"\n${steps}`,
            ['2:1: it is not YAML: found invalid Unicode character escape code'],
        ],
        [
            'an escape go-yaml does not know',
            `kind: recipe\nname: "a\\/b"\n${steps}`,
            ['2:1: it is not YAML: found unknown escape character'],
        ],
        [
            'a YAML other than 1.1',
            `%YAML 1.2\n---\nkind: recipe\nname: soup\n${steps}`,
            ['1:1: it is not YAML: found incompatible YAML document'],
        ],
        [
            'a nesting deeper than the oracle reads',
            `kind: recipe\nname: soup\n${steps}note: ${'['.repeat(10_001)}${']'.repeat(10_001)}\n`,
            ['1:1: it is not YAML: exceeded max depth of 10000'],
        ],
        [
            'a merge key',
            `kind: recipe\nname: soup\n${steps}<<: {heat: low}\n`,
            ['5:1: a merge key (`<<`) is not read: write the keys where they are used'],
        ],
    ])('%s is refused as the oracle refuses it', (_does, raw, said) => {
        // Given - a document holding one hostile thing

        // Then - it is refused in the oracle's words
        expect(sentences(raw)).toStrictEqual(said);
    });

    test.each([
        [
            'a line break of YAML 1.1',
            `kind: recipe\nname: so${String.fromCodePoint(0x20_28)}up\n${steps}`,
            '1:1: it is not YAML: it holds a line break of YAML 1.1 (U+0085, U+2028 or U+2029) unescaped',
        ],
        [
            'a quoted text that spans lines outside brackets',
            `kind: recipe\nname: "so\nup"\n${steps}`,
            '1:1: it is not YAML: a quoted text that spans lines outside brackets is read otherwise by go-yaml',
        ],
        [
            'a word inside brackets that ends with a colon',
            `kind: recipe\nname: soup\n${steps}tags: [a:]\n`,
            '5:1: it is not YAML: a word inside brackets that opens with `?` or ends with `:` is read otherwise by go-yaml',
        ],
        [
            'a comment against a quoted word',
            `kind: recipe\nname: "soup"#\n${steps}`,
            '2:1: it is not YAML: a `#` that follows a word with no blank is read otherwise by go-yaml',
        ],
        [
            'an anchor named with a colon',
            `kind: recipe\nname: soup\n${steps}note:\n    &a: says: x\n`,
            '6:1: it is not YAML: an anchor named by more than letters, digits, `-` and `_` is read otherwise by go-yaml',
        ],
    ])('%s, which the oracle reads, is refused (a row of the divergences)', (_does, raw, said) => {
        // Given - a document the oracle reads otherwise than the parser

        // Then - the port refuses it rather than read another tree
        expect(sentences(raw)).toStrictEqual([said]);
    });

    test.each([
        ['a lone surrogate', Uint8Array.from([0x6b, 0x3a, 0x20, 0xed, 0xa0, 0x80, 0x0a])],
        ['a byte that starts no character', Uint8Array.from([0x6b, 0x3a, 0x20, 0xff, 0x0a])],
        ['a character cut short', Uint8Array.from([0x6b, 0x3a, 0x20, 0xc3])],
        ['a UTF-16 file', Uint8Array.from([0xff, 0xfe, 0x6b, 0x00, 0x3a, 0x00])],
    ])('bytes that are not UTF-8, %s, are refused before they are parsed', (_does, raw) => {
        // Given - bytes no text is

        // Then - the file is refused whole, as the oracle refuses it, in the port's words
        expect(sentences(raw)).toStrictEqual(['1:1: it is not YAML: it is not UTF-8']);
    });

    test('a file larger than the bound is refused before it is decoded', () => {
        // Given - one byte more than a document holds
        const raw = new Uint8Array(largest + 1).fill(0x61);

        // Then - it is refused by its size alone
        expect(sentences(raw)).toStrictEqual([
            `1:1: it is not read: it holds more than ${String(largest)} bytes`,
        ]);
    });
});
