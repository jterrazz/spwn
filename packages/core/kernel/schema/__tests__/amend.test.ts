import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

import { amend } from '../amend.ts';
import { add, changed, drop, replaced, set } from './support/amendments.ts';
import { chanceOf, madeOf } from './support/chance.ts';
import { changesOf, expected as meant, moved, ownersOf, saidOf } from './support/said.ts';

function fixture(name: string): string {
    return readFileSync(new URL(name, import.meta.url), 'utf8');
}

const kitchen = fixture('__fixtures__/amend/kitchen.yaml');
const pantry = fixture('__fixtures__/amend/pantry.yaml');

// value: the first seeds of four runs of a thousand documents, so that none takes the time a slow machine gives one test.
const runs = [1, 1001, 2001, 3001];
const seedsOf = (first: number): readonly number[] =>
    Array.from({ length: 1000 }, (_, at) => first + at);

describe('amend', () => {
    test.each([
        ['a quoted item', kitchen, drop('packs', '@house/knives'), "    - '@house/knives'\n"],
        [
            'an item with a comment on its line, and the comment',
            kitchen,
            drop('tools', '@house/peeler'),
            "    - '@house/peeler' # é left-handed\n",
        ],
        [
            'an item under a comment, and never the comment',
            kitchen,
            drop('tools', '@maker/board'),
            "    - '@maker/board'\n",
        ],
        [
            'an item in braces',
            kitchen,
            drop('tools', '@maker/whisk'),
            "    - { name: '@maker/whisk', via: hand }\n",
        ],
        [
            'an item on several lines',
            kitchen,
            drop('tools', '@maker/oven'),
            "    - name: '@maker/oven' # the old one\n      via: gas\n",
        ],
        ['the last item, above comments', kitchen, drop('tools', 'scale'), '    - scale\n'],
        ['an item at the margin', pantry, drop('tools', 'flour'), '- flour\n'],
        ['a text written under a bar', pantry, drop('tools', 'salt\n'), '- |\n  salt\n'],
        ['a folded text', pantry, drop('tools', 'brown sugar'), '- >-\n  brown\n  sugar\n'],
    ])('drops %s', (_name, raw, change, from) => {
        // Given - a document a person keeps

        // Then - the lines of the item are gone, and every other byte is as it was
        expect(changed(raw, change)).toBe(replaced(raw, from, ''));
    });

    test.each([
        [
            'an item right after the last, in its quotes, before the comments',
            kitchen,
            add('packs', '@house/pans'),
            ["    - '@house/pots'\n", "    - '@house/pots'\n    - '@house/pans'\n"],
        ],
        [
            'an item with quotes it cannot stand without',
            kitchen,
            add('tools', '@maker/fork'),
            ['    - scale\n', "    - scale\n    - '@maker/fork'\n"],
        ],
        [
            'an item with what it says more',
            kitchen,
            add('tools', '@maker/fork', { via: 'on' }),
            ['    - scale\n', "    - scale\n    - { name: '@maker/fork', via: 'on' }\n"],
        ],
        [
            'an item after a folded text',
            pantry,
            add('tools', 'tea'),
            ['  sugar\n', '  sugar\n- tea\n'],
        ],
        [
            'an item to an empty list, one a line from then on',
            pantry,
            add('packs', 'jars'),
            ['packs: []\n', 'packs:\n- jars\n'],
        ],
        [
            'a list the document does not write',
            pantry,
            add('dishes', '@house/plate'),
            ['  water: 3L # and ice\n', "  water: 3L # and ice\ndishes:\n- '@house/plate'\n"],
        ],
        ['a value in braces', kitchen, set('size.burners', 6), ['burners: 4', 'burners: 6']],
        ['a value one a line', pantry, set('size.water', '5L'), ['water: 3L', 'water: 5L']],
        ['a quoted value', kitchen, set('stove', 'wood'), ["'@maker/gas-4'", "'wood'"]],
        [
            'a key in braces',
            kitchen,
            set('size.doors', 2),
            ['shelf: 256L }', 'shelf: 256L, doors: 2 }'],
        ],
        [
            'a key one a line',
            pantry,
            set('size.doors', 2),
            ['water: 3L # and ice\n', 'water: 3L # and ice\n  doors: 2\n'],
        ],
        [
            'a map the document does not write',
            kitchen,
            set('door.width', '90cm'),
            ['update-at: never\n', 'update-at: never\ndoor: { width: 90cm }\n'],
        ],
        [
            'a key the document does not write',
            kitchen,
            set('floor', 'on'),
            ['update-at: never\n', "update-at: never\nfloor: 'on'\n"],
        ],
    ])('writes %s', (_name, raw, change, [from = '', to = '']) => {
        // Given - a document a person keeps

        // Then - only the lines meant are written, and asked twice nothing more is
        const once = changed(raw, change);
        expect(once).toBe(replaced(raw, from, to));
        expect(changed(once, change)).toBe(once);
    });

    test.each([
        ['tools: [a, b, c]', drop('tools', 'a'), 'tools: [b, c]'],
        ['tools: [a, b, c]', drop('tools', 'b'), 'tools: [a, c]'],
        ['tools: [a, b, c] # d', drop('tools', 'c'), 'tools: [a, b] # d'],
        ['tools: [a, b, ]', drop('tools', 'b'), 'tools: [a, ]'],
        ['tools: [ a ]', drop('tools', 'a'), 'tools: []'],
        ['tools: [a, "b"]', add('tools', 'c'), 'tools: [a, "b", "c"]'],
        ['tools: [a, b, ]', add('tools', 'c'), 'tools: [a, b, c, ]'],
        ["tools: [{ name: 'a' }]", add('tools', "l'eau"), "tools: [{ name: 'a' }, 'l''eau']"],
        ['tools: [] # none', add('tools', 'a'), 'tools: # none\n    - a'],
        ['tools: # none', add('tools', 'a'), 'tools: # none\n    - a'],
        ['size: {}', set('size.water', '1L'), 'size: { water: 1L }'],
        ['size:', set('size.water', '1L'), 'size: { water: 1L }'],
        ['stove: # later', set('stove', 'gas'), 'stove: gas # later'],
        ['{"stove": "gas"}', set('stove', String.raw`a"b\c`), String.raw`{"stove": "a\"b\\c"}`],
    ])('%s, %j', (raw, change, expected) => {
        // Given - a list or a map in brackets, empty, or not filled yet

        // Then - the brackets, the spaces and the comment around the change stay
        expect(changed(raw, change)).toBe(expected);
        expect(changed(`${raw}\n`, change)).toBe(`${expected}\n`);
    });

    test('a list whose only item goes is empty, never absent, and takes the item back', () => {
        // Given - a list of one item, a comment on its key and one above the item
        const raw = 'tools: # all\n  # sharp\n  - knife\nlight: low\n';

        // Then - the list is written empty: a key that holds nothing means something else
        const without = changed(raw, drop('tools', 'knife'));
        expect(without).toBe('tools: [] # all\n  # sharp\nlight: low\n');
        expect(changed(without, add('tools', 'knife'))).toBe(
            'tools: # all\n    - knife\n  # sharp\nlight: low\n',
        );
    });

    test.each([
        [
            'the second line of its comment',
            'tools:\n  - knife # sharp,\n          # and old\nz: 1\n',
            add('tools', 'pan'),
            ['# and old\n', '# and old\n  - pan\n'],
        ],
        [
            'a comment under its keys, after an empty line',
            'tools:\n  - name: a\n    via: b\n\n    # why\n  # - c\n',
            add('tools', 'pan'),
            ['# why\n', '# why\n  - pan\n'],
        ],
        [
            'a comment that ends the text',
            'tools:\n  - a\n    # why',
            add('tools', 'pan'),
            ['# why', '# why\n  - pan'],
        ],
        [
            'a comment under the last key',
            'size:\n  water: 3L # and ice,\n            # crushed\n  # shelf\n',
            set('size.doors', 2),
            ['# crushed\n', '# crushed\n  doors: 2\n'],
        ],
    ])('%s stays with what it is written for', (_name, raw, change, [from = '', to = '']) => {
        // Given - a comment deeper than the last item of a list or the last key of a map

        // Then - what is added comes after it
        expect(changed(raw, change)).toBe(replaced(raw, from, to));
    });

    test.each([
        ["a: '4'\n", set('a', 4), 'a: 4\n'],
        ['a: 4\n', set('a', '4'), "a: '4'\n"],
        ['a: true\n', set('a', 'true'), "a: 'true'\n"],
        ['a: ~\n', set('a', '~'), "a: '~'\n"],
        ['a: # none\n', set('a', ''), "a: '' # none\n"],
        ['tools: [b]\n', add('tools', 'a:'), "tools: [b, 'a:']\n"],
    ])('%j is not yet what %j says', (raw, change, to) => {
        // Given - a value of the same letters and another kind, or one that plain letters would not say

        // Then - it is written in the kind asked, and once written it is so already
        expect(changed(raw, change)).toBe(to);
        expect(changed(to, change)).toBe(to);
    });

    test('the empty lines after a text under a bar stay when it goes', () => {
        // Given - an item that ends in such a text, apart from the next
        const raw = 'tools:\n  - |\n    salt\n\n\n  - b\n';

        // Then - only its own lines go
        expect(changed(raw, drop('tools', 'salt\n'))).toBe('tools:\n\n\n  - b\n');
    });

    test('a comment that ends the text never becomes the comment of an added key', () => {
        // Given - a list whose last lines are commented out
        const raw = 'tools:\n    - knife\n    # - fork\n';

        // Then - an empty line keeps them apart
        expect(changed(raw, add('packs', 'a'))).toBe(`${raw}\npacks:\n    - a\n`);
    });

    test('line ends of Windows, a mark of byte order, wide characters and no last line break are kept', () => {
        // Given - the kitchen as another system saves it, with a character of two units before a column
        const raw = `\u{FEFF}${kitchen.replace('café', '😀 café').replaceAll('\n', '\r\n').trimEnd()}`;

        // Then - each change lands where it would, with the line ends of the text
        expect(changed(raw, add('packs', '@house/pans'))).toBe(
            replaced(raw, "'@house/pots'\r\n", "'@house/pots'\r\n    - '@house/pans'\r\n"),
        );
        expect(changed(raw, add('dishes', 'bowl'))).toBe(`${raw}\r\ndishes:\r\n    - bowl`);
        expect(changed(raw, drop('tools', 'scale'))).toBe(replaced(raw, '    - scale\r\n', ''));
        expect(changed('size: { é😀: 😀é, w: 1 }', set('size.w', 2))).toBe(
            'size: { é😀: 😀é, w: 2 }',
        );
    });

    test.each([
        ['brackets over several lines', 'tools: [\n  a,\n  b\n]\n', drop('tools', 'a'), 1],
        ['brackets over several lines', 'tools: [\n  a, # b\n]\n', add('tools', 'c'), 1],
        ['braces over several lines', 'size: {\n  a: 1\n}\n', set('size.b', 2), 1],
        ['an item twice', 'tools:\n  - a\n  - a\n', drop('tools', 'a'), 3],
        [
            'a comment inside the item',
            'tools:\n  - name: a\n    # why\n    via: b\n  - c\n',
            drop('tools', 'a'),
            2,
        ],
        [
            'a comment under the item',
            'tools:\n  - name: a\n    via: b\n    # keep until March\n  - name: c\n',
            drop('tools', 'a'),
            2,
        ],
        [
            'a comment of two lines beside the item',
            'tools:\n  - a # b\n      # c\n',
            drop('tools', 'a'),
            2,
        ],
        [
            'a deep comment under a shallow one',
            'tools:\n  - a\n# b\n      # c\n',
            add('tools', 'd'),
            2,
        ],
        [
            'a deep comment under an empty list',
            'tools: [] # a,\n          # b\n',
            add('tools', 'c'),
            1,
        ],
        ['a number of the same letters', 'tools:\n  - 4\n', add('tools', '4'), 2],
        ['a number of the same letters', 'tools:\n  - 4\n', drop('tools', '4'), 2],
        ['a key after a question mark', '? tools\n: - a\n  - b\n', drop('tools', 'a'), 2],
        ['a tagged item', 'tools:\n  - !!str a\n  - b\n', drop('tools', 'a'), 2],
        ['a written null', 'tools: ~\n', add('tools', 'a'), 1],
        ['no list', 'tools: a\n', add('tools', 'b'), 1],
        ['no map', 'size: a\n', set('size.b', 1), 1],
        ['a list where one value goes', 'extends: [a, b]\n', set('extends', 'c'), 1],
        ['a value under a bar', 'stove: |\n  a\n', set('stove', 'b'), 1],
        ['a whole document in braces', '{ a: b }\n', add('tools', 'c'), 1],
        ['a document that is a list', '- a\n', add('tools', 'c'), 1],
        ['an end of document', 'a: b\n...\n', add('tools', 'c'), 1],
        ['a last text that would grow', 'a: |\n  b', add('tools', 'c'), 1],
        ['a value of two lines', 'a: b\n', set('a', 'b\nc'), 1],
        ['a number nobody can write', 'a: b\n', set('a', Number.NaN), 1],
    ])('leaves %s to a person', (_name, raw, change, line) => {
        // Given - a shape no line of which can be changed alone

        // Then - nothing is given but the line to open and why
        expect(amend(raw, change)).toMatchObject({ kind: 'refused', line, refusal: 'by-hand' });
    });

    test.each([
        ['anchors', 'a: &b c\n', 1],
        ['a key written twice', 'a: b\na: c\n', 2],
        ['a second document', 'a: b\n---\nc: d\n', 2],
        ['no YAML', 'a: [b\n', 1],
        ['nothing', '', 1],
        ['half a character', 'a: "\uD800"\n', 1],
    ])('does not touch a text with %s', (_name, raw, line) => {
        // Given - a text the reader refuses

        // Then - it is said invalid before any change is tried
        expect(amend(raw, add('tools', 'c'))).toMatchObject({
            kind: 'refused',
            line,
            refusal: 'invalid',
        });
    });

    test.each(runs)(
        'on documents made by chance from %i, a change reads as expected or is refused, and no comment moves',
        (first) => {
            // Given - a thousand documents of a fixed seed, each item dropped and items added
            const wrong: string[] = [];
            let [amended, refused] = [0, 0];
            for (const seed of seedsOf(first)) {
                const { names, raw } = madeOf(chanceOf(seed));
                for (const change of changesOf(names)) {
                    const made = amend(raw, change);
                    if (made.kind === 'refused') {
                        refused += made.refusal === 'by-hand' ? 1 : Number.POSITIVE_INFINITY;
                    } else {
                        amended++;
                        const right = saidOf(made.text) === meant(raw, change);
                        const comments = moved(raw, made.text, change);
                        const owned = isDeepStrictEqual(ownersOf(made.text), ownersOf(raw));
                        wrong.push(...(right && owned ? [] : [raw, made.text]), ...comments);
                    }
                }
            }

            // Then - nearly all are changed, and what is refused is the few shapes left to a person
            expect(wrong).toStrictEqual([]);
            expect(amended).toBeGreaterThan(3750);
            expect(refused / amended).toBeLessThan(0.15);
        },
    );

    test.each(runs)(
        'a text with one character changed, from %i, is refused or reads as expected',
        (first) => {
            // Given - documents of a fixed seed with one character taken away or replaced
            const chance = chanceOf(first + 6);
            const strange = [
                '',
                '#',
                ':',
                '-',
                '[',
                ']',
                '{',
                '}',
                ',',
                "'",
                '"',
                '\n',
                '\t',
                ' ',
                '|',
            ];
            const wrong: string[] = [];
            let amended = 0;
            for (const seed of seedsOf(first)) {
                const { names, raw } = madeOf(chanceOf(seed));
                const at = chance(raw.length);
                const put = strange[chance(strange.length)] ?? '';
                const broken = raw.slice(0, at) + put + raw.slice(at + 1);
                for (const change of changesOf(names)) {
                    const made = amend(broken, change);
                    if (made.kind === 'amended') {
                        amended++;
                        wrong.push(
                            ...(saidOf(made.text) === meant(broken, change) ? [] : [broken]),
                        );
                    }
                }
            }

            // Then - what is given back holds what it held, but for the change
            expect(wrong).toStrictEqual([]);
            expect(amended).toBeGreaterThan(2500);
        },
    );
});
