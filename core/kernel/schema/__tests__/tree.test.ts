import { largest } from '../schema.ts';
import {
    besideJson,
    directives,
    growth,
    head,
    hostile,
    linear,
    rewritten,
    steps,
} from './__setup__/hostile.ts';
import { recipes } from './__setup__/recipes.ts';

const separator = String.fromCodePoint(0x20_28);

function sentences(raw: string | Uint8Array): readonly string[] {
    return recipes.parse('hostile.yaml', raw)[2].sentences();
}

function boiled(written: string): string | undefined {
    return recipes.parse('read.yaml', `${head}steps:\n    - boil: ${written}`)[0]?.steps[0]?.boil;
}

describe('tree', () => {
    test.each(Object.entries(hostile))('a reading stays linear on 400 kB of %s', (_does, shape) => {
        // Given - 400 kB a hostile writer shaped, and a quarter of it

        // Then - four times the size costs about four times as much
        const [grown] = growth(shape);
        expect(shape(4).length).toBeGreaterThan(300_000);
        expect(grown).toBeLessThan(linear);
    });

    test('a reading of JSON costs no more than a hundred of JSON.parse', () => {
        // Given - 400 kB of JSON, which costs 20 to 45 readings of `JSON.parse` whatever the host
        const raw = hostile['one JSON line of many keys']?.(4) ?? '';

        // Then - a parser grown several times slower at every size, its growth unchanged, is past it
        expect(raw.length).toBeGreaterThan(300_000);
        expect(besideJson(raw)).toBeLessThan(100);
    });

    test('100,000 directives of tags, 1.5 MB, are read in the time their bytes cost', () => {
        // Given - a size at which a scan of the handles for each new one takes most of the reading
        const raw = directives(4);
        const [grown, said] = growth(directives);

        // Then - the document is read whole, and costs about four times a quarter of it
        expect(raw.length).toBeGreaterThan(1_300_000);
        expect(said).toStrictEqual([]);
        expect(grown).toBeLessThan(linear);
    });

    test('1 MB of one key written again and again are refused in the time their bytes cost', () => {
        // Given - 200,000 lines that write the same key, and a quarter of them
        const [grown, said] = growth(rewritten);

        // Then - the first thousand are listed, the others counted, and they cost about four times a quarter of them
        expect(said).toHaveLength(1001);
        expect(said.at(-1)).toBe(
            '1005:1: 199000 more are refused and not listed: a reading lists the first 1000',
        );
        expect(grown).toBeLessThan(linear);
    });

    test('a key a plain object answers for is a key like any other, and touches no prototype', () => {
        // Given - the keys every JavaScript object answers for
        const said = sentences(
            `${head}${steps}__proto__: {polluted: true}\nconstructor: x\ntoString: x\nhasOwnProperty: x\n`,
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
        ['a tag of another type', '!!binary aGk=\n', 'aGk='],
        ['a tag no type is', '!!timestamp nope\n', 'nope'],
        ['a tag of its own', '!custom x\n', 'x'],
        ['a tag written with a comma', '!x,y z\n', 'z'],
        ['a text under `|` that ends the file', '|\n        water', 'water'],
        ['a text under `>` that ends the file', '>\n        water', 'water'],
        ['a text under `|2` that ends the file', '|2\n        water', 'water'],
        ['a text under `|+` that ends the file', '|+\n        water', 'water'],
        ['a text under `|` with its line break', '|\n        water\n', 'water\n'],
        ['a quoted text on two lines', '"hot\n      water"\n', 'hot water'],
        ['a quoted text with an empty line', '"hot\n\n      water"\n', 'hot\nwater'],
        ['a quoted text with an escaped line break', '"hot\\\n      water"\n', 'hotwater'],
        ['a quoted text that continues at the margin', '"hot\nwater"\n', 'hot water'],
        ['a single-quoted text on two lines', "'hot\n      water'\n", 'hot water'],
        ['a plain text on two lines', 'hot\n        water\n', 'hot water'],
        ['a line separator inside quotes', `"so${separator}up"\n`, `so${separator}up`],
        ['a quote escaped as go-yaml knows it', '"\\\'"\n', "'"],
        ['a comment against a quoted word', '"water"#\n', 'water'],
    ])('%s is read as the oracle reads it', (_does, written, text) => {
        // Given - a step that boils what is written

        // Then - the text read is the oracle's
        expect(boiled(written)).toBe(text);
    });

    test.each([
        [
            'a NUL byte',
            `kind: recipe\nname: s\u0000p\n${steps}`,
            '1:1: it is not YAML: control characters are not allowed',
        ],
        [
            'a lone surrogate written as an escape',
            `kind: recipe\nname: "a\\ud800b"\n${steps}`,
            '2:1: it is not YAML: found invalid Unicode character escape code',
        ],
        [
            'a code past the last plane',
            `kind: recipe\nname: "a\\U00110000b"\n${steps}`,
            '2:1: it is not YAML: found invalid Unicode character escape code',
        ],
        [
            'an escape go-yaml does not know',
            `kind: recipe\nname: "a\\/b"\n${steps}`,
            '2:1: it is not YAML: found unknown escape character',
        ],
        [
            'a YAML other than 1.1',
            `%YAML 1.2\n---\n${head}${steps}`,
            '1:1: it is not YAML: found incompatible YAML document',
        ],
        [
            'an escaped quote that ends the file',
            `${head}steps:\n    - boil: "abc\\"`,
            '4:1: it is not YAML: found unexpected end of stream',
        ],
        [
            'a tag with nothing after it inside brackets',
            `${head}steps: [{boil: !!str}]\n`,
            '3:1: it is not YAML: did not find expected whitespace or line break',
        ],
        [
            'a tag with no name',
            `${head}steps:\n    - boil: !! x\n`,
            '4:1: it is not YAML: did not find expected tag URI',
        ],
        [
            'a word that opens with a colon inside brackets',
            `${head}steps: [{boil: :a}]\n`,
            '2:1: it is not YAML: did not find expected node content',
        ],
        [
            'a question mark inside a word inside brackets',
            `${head}steps: [{boil: a?b}]\n`,
            "2:1: it is not YAML: did not find expected ',' or '}'",
        ],
        [
            'a list written with dashes inside brackets',
            `${head}${steps}tags: [\n  - b]\n`,
            '5:1: it is not YAML: did not find expected node content',
        ],
        [
            'a line of a tab alone between two keys',
            `${head}\t\n${steps}`,
            '2:1: it is not YAML: found a tab character that violates indentation',
        ],
        [
            'a line of a blank and a tab after a quoted text',
            `kind: recipe\nname: "soup"\n \t\n${steps}`,
            '3:1: it is not YAML: found character that cannot start any token',
        ],
        [
            'a line of a tab after a quoted text',
            `kind: recipe\nname: "soup"\n\t\n${steps}`,
            '3:1: it is not YAML: found character that cannot start any token',
        ],
        [
            'a tab and a comment between two keys',
            `${head}\t# hot\n${steps}`,
            '2:1: it is not YAML: found a tab character that violates indentation',
        ],
        [
            'an alias no anchor names',
            `${head}steps:\n    - boil: *b\n`,
            "1:1: it is not YAML: unknown anchor 'b' referenced",
        ],
        [
            'a merge key',
            `${head}${steps}<<: {heat: low}\n`,
            '5:1: a merge key (`<<`) is not read: write the keys where they are used',
        ],
        [
            'a second document',
            `${head}${steps}--- |\n  second`,
            '5:1: it holds a second document: a file is one document',
        ],
    ])('%s is refused as the oracle refuses it', (_does, raw, said) => {
        // Given - a document holding one thing the oracle refuses

        // Then - it is refused in the oracle's words, at the oracle's line
        expect(sentences(raw)).toStrictEqual([said]);
    });

    test.each([
        ['brackets', `note: ${'['.repeat(257)}${']'.repeat(257)}\n`, 5],
        ['dashes', `note:\n${'- '.repeat(257)}x\n`, 5],
        ['question marks', `${'? '.repeat(257)}x\n`, 4],
    ])('a nesting of 257 %s, which the oracle reads, is refused', (_does, nested, line) => {
        // Given - one level more than the port reads (a row of the divergences)

        // Then - it is refused before any call stack is as deep
        expect(sentences(`${head}${steps}${nested}`)).toStrictEqual([
            `${String(line)}:1: it is not YAML: exceeded max depth of 256`,
        ]);
    });

    test('a nesting of 256, the deepest the port reads, is read', () => {
        // Given - 256 brackets, and 255 dashes under the key that holds them
        const brackets = `note: ${'['.repeat(256)}${']'.repeat(256)}\n`;
        const dashes = `note:\n${'- '.repeat(255)}x\n`;

        // Then - neither is refused by its depth: each is only no note
        expect(sentences(`${head}${steps}${brackets}`).join('\n')).not.toContain('depth');
        expect(sentences(`${head}${steps}${dashes}`).join('\n')).not.toContain('depth');
    });

    test('a nesting far past the bound is refused, never an error of the program', () => {
        // Given - 100,000 levels of each way a document nests
        const deep = ['[', '{a: ', '- ', '? '].map(
            (one) => `${head}${steps}x: ${one.repeat(100_000)}`,
        );

        // Then - each is refused by its depth
        expect(deep.map((raw) => sentences(raw).length)).toStrictEqual([1, 1, 1, 1]);
    });

    test('a file larger than the bound is refused before it is decoded', () => {
        // Given - one byte more than a document holds, and a text of fewer characters that is more bytes
        const raw = new Uint8Array(largest + 1).fill(0x61);
        const wide = 'é'.repeat(largest / 2 + 1);

        // Then - both are refused by their size in bytes alone
        const said = `1:1: it is not read: it holds more than ${String(largest)} bytes`;
        expect(sentences(raw)).toStrictEqual([said]);
        expect(sentences(wide)).toStrictEqual([said]);
    });
});
