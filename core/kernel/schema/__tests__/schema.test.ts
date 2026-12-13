import {
    atLeast,
    Document,
    effect,
    fallback,
    label,
    list,
    nonEmpty,
    object,
    orOne,
    required,
    retired,
    string,
} from '../schema.ts';
import type { Refusals } from '../schema.ts';
import type { Bound } from '../types.ts';
import { noted, recipes } from './__setup__/recipes.ts';

// value: a pot, which holds a list of names, or one name written alone.
const names = list(string(nonEmpty()), atLeast(1), orOne());
const pot = new Document({
    kind: 'pot',
    root: object('a pot', 'What a pot holds.', {
        holds: required(names, 'What it holds.', effect),
    }),
});

function refusalsOf(document: string): Refusals {
    return recipes.parse('soup.yaml', document)[2];
}

describe('schema', () => {
    test('testEveryRefusalOfAFileIsAnsweredAtOnce', () => {
        // Given - a recipe that holds one of every refusal a reading makes
        const given = [
            'kind: recipe',
            'title: Soup',
            'nam: soup',
            'serves: 3',
            'steps:',
            '    - boil: water',
            '      fry: onions',
            '    - {}',
            "tags: [hot, hot, '']",
            'heat: hi',
            'note: later',
            '',
        ].join('\n');
        const refusals = refusalsOf(given);

        // Then - every refusal is answered at once, in the order of the file, as one error too
        expect(refusals.sentences()).toStrictEqual([
            '1:1: it has no `name`',
            '2:1: `title` is no key of a recipe now: it is `name` now',
            '3:1: `nam` is no key of a recipe; the nearest is `name`',
            '4:9: `serves` is a number, where `true` or `false` is expected',
            '7:7: `steps[0]` is cooked one way, by `boil` or by `fry`, and it has `boil` and `fry`',
            '8:7: `steps[1]` is cooked one way, by `boil` or by `fry`, and it has none',
            '9:13: `tags` holds `hot` twice',
            '9:18: `tags[2]` is empty',
            '10:7: `heat` is `hi`, and it is one of `low`, `high`; the nearest is `high`',
            '11:7: `note` is text, where a map of keys is expected',
        ]);
        expect(refusals.error().startsWith('soup.yaml:1:1: it has no `name`\n')).toBe(true);
        expect(refusals.error().endsWith('\nevery key it reads: docs/recipes.md')).toBe(true);
        expect([
            refusals.list[2]?.nearest,
            refusals.list[4]?.path,
            refusals.list[4]?.property(),
            refusals.list[4]?.rule,
        ]).toStrictEqual(['name', 'steps[0]', 'steps', 'two.way']);
    });

    test.each([
        ['a whole recipe', 'kind: recipe\nname: soup\nsteps:\n    - boil: water\n', []],
        [
            'no kind',
            'name: soup\nsteps:\n    - boil: water\n',
            ['1:1: it has no `kind`: a recipe opens with `kind: recipe`'],
        ],
        [
            'another kind',
            'kind: menu\nname: soup\nsteps:\n    - boil: water\n',
            ['1:1: its kind is not `recipe`'],
        ],
        [
            'a name that does not fit',
            'kind: recipe\nname: Soup\nsteps:\n    - boil: water\n',
            ['2:7: `name` is not lowercase letters'],
        ],
        [
            'no step',
            'kind: recipe\nname: soup\nsteps: []\n',
            ['3:8: `steps` holds 0, and it holds at least 1'],
        ],
        [
            'a word outside the list, with none near',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: volcanic\n',
            ['5:7: `heat` is `volcanic`, and it is one of `low`, `high`'],
        ],
        [
            'a key below the root that is none',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\nnote:\n    says: slowly\n    sais: slowly\n',
            ['7:5: `note.sais` is no key of a note; the nearest is `says`'],
        ],
        [
            'a rule across keys, at the key it names',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: high\n',
            ['5:1: it is hot and has no tag: a hot recipe says why'],
        ],
        [
            'a list where keys are expected',
            '- kind: recipe\n',
            ['1:1: it is a list, where a map of keys is expected'],
        ],
        ['an empty file', '', ['1:1: it is empty']],
        [
            'what is not YAML',
            'kind: recipe\nname: [soup\n',
            ["1:1: it is not YAML: did not find expected ',' or ']'"],
        ],
        [
            'a key written twice',
            'kind: recipe\nname: soup\nname: stew\nsteps:\n    - boil: water\n',
            ['3:1: `name` is written twice, the first time at line 2'],
        ],
        [
            'an anchor and its alias',
            'kind: recipe\nname: &n soup\nsteps:\n    - boil: *n\n',
            [
                '2:7: an anchor (`&n`) is not read: write the value where it is used',
                '4:13: an alias (`*n`) is not read: write the value where it is used',
                '4:13: `steps[0].boil` is nothing, where text is expected',
            ],
        ],
        [
            'a second document',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\n---\nkind: recipe\n',
            ['5:1: it holds a second document: a file is one document'],
        ],
    ])('testEachRefusalInItsWords: %s', (_does, given, says) => {
        // Given - a recipe with one thing wrong, or none
        const refusals = refusalsOf(given);

        // Then - the refusal is said in its exact words
        expect(refusals.sentences()).toStrictEqual(says);
    });

    test('testADocumentIsReadIntoItsStruct', () => {
        // Given - a whole recipe that leaves its tags and its serving out
        const [read, root, refusals] = recipes.parse(
            'soup.yaml',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\n    - fry: onions\nheat: low\nnote:\n    says: slowly\n',
        );

        // Then - an absent optional key is left out, an absent defaulted key is its default, and the tree keeps places
        expect(refusals.sentences()).toStrictEqual([]);
        expect(read).toStrictEqual({
            heat: 'low',
            name: 'soup',
            note: { says: 'slowly' },
            serves: true,
            steps: [{ boil: 'water' }, { fry: 'onions' }],
        });
        expect(root?.at('steps.fry').map((one) => [one.text, one.line])).toStrictEqual([
            ['onions', 5],
        ]);
    });

    test('testAKeyThatFallsBackToNothingIsNeverHandedAsRead', () => {
        // Given - a lamp whose key falls back, bound by hand with no default to fall back to
        const mute: Bound<string, typeof fallback> = {
            of: string(),
            presence: fallback,
            role: label,
            says: 'The word.',
        };
        const lamp = new Document({
            kind: 'lamp',
            root: object('a lamp', 'A lamp.', { says: mute }),
        });

        // When - a lamp is read that leaves the key out
        const [read, root, refusals] = lamp.parse('lamp.yaml', 'kind: lamp\n');

        // Then - the tree is there, nothing is refused, and no half-read lamp is handed as a lamp
        expect(root).not.toBeNull();
        expect(refusals.sentences()).toStrictEqual([]);
        expect(read).toBeUndefined();
    });

    test.each(['Soup', '[a, list]', '{deep: {deeper: 1}}', 'true'])(
        'testARetiredKeyIsWordsAndABindingIsWhole: whatever is held under a retired key, %s',
        (held) => {
            // Given - a recipe that writes a retired key, holding anything
            const refusals = refusalsOf(
                `kind: recipe\ntitle: ${held}\nname: soup\nsteps:\n    - boil: water\n`,
            );

            // Then - it is refused in the words of the hint alone
            expect(refusals.sentences()).toStrictEqual([
                '2:1: `title` is no key of a recipe now: it is `name` now',
            ]);
        },
    );

    test('testARetiredKeyIsWordsAndABindingIsWhole', () => {
        // Given - a retired key below the root, and a description that binds a key it retires
        const below = refusalsOf(
            'kind: recipe\nname: soup\nsteps:\n    - fry: onions\n      roast: [any, thing]\n',
        );
        const bound = new Document({
            kind: 'note',
            retired: [retired('says', 'it is gone')],
            root: noted,
        });

        // Then - the retired key is refused by its own rule, and the binding is refused when it is described
        expect([below.sentences(), below.list[0]?.rule]).toStrictEqual([
            ['5:7: `steps[0].roast` is no key of a step now: it is `fry` now'],
            'retired.steps.roast',
        ]);
        expect(() => bound.properties()).toThrow(
            'schema: note: the key `says` is retired and bound: a retired key is the words of a refusal alone',
        );
        expect(() => object('a lot', 'A lot.', { 1: required(string(), 'One.', label) })).toThrow(
            'schema: a lot: the key `1` is a number, which an object does not keep in its place',
        );
    });

    // invariant: a list that takes one item written alone reads a text as the list of that item, refuses it as its
    // item would be refused, and refuses every other form, saying both forms it takes.
    test.each([
        ['one item written alone', 'kind: pot\nholds: soup\n', ['soup'], []],
        ['a list', 'kind: pot\nholds: [soup, tea]\n', ['soup', 'tea'], []],
        ['an empty text', "kind: pot\nholds: ''\n", undefined, ['2:8: `holds` is empty']],
        [
            'a map',
            'kind: pot\nholds: {a: b}\n',
            undefined,
            ['2:8: `holds` is a map of keys, where a list or one text is expected'],
        ],
    ])('a list that takes one item alone, given %s', (_given, raw, holds, says) => {
        // Given - a pot that holds a list of names, or one name alone

        // When - the pot is read
        const [read, , refusals] = pot.parse('pot.yaml', raw);

        // Then - what it holds, or the refusal in its exact words
        expect([read?.holds, refusals.sentences()]).toStrictEqual([holds, says]);
    });
});
