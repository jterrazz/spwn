import { bites, Document, exercises, label, object, required, retired, string } from '../schema.ts';
import type { Property } from '../schema.ts';
import { noted, recipes } from './__setup__/recipes.ts';

// value: a fake kitchen: it lights the fire a recipe asks for, and answers what it saw.
function lit(want: string): (document: string) => string {
    return (document) => {
        const [read, , refusals] = recipes.parse('soup.yaml', document);
        if (refusals.length > 0) {
            return refusals.error();
        }
        return read?.heat === want
            ? ''
            : `the fire is \`${read?.heat ?? ''}\`, where \`${want}\` was asked`;
    };
}

// value: a fake kitchen that lights any fire, and sees only that one is lit.
function anyFire(document: string): string {
    const [read] = recipes.parse('soup.yaml', document);
    return (read?.heat ?? '') === '' ? 'no fire is lit' : '';
}

// value: a fake table that serves only a recipe that says it is served.
function served(document: string): string {
    const [read] = recipes.parse('soup.yaml', document);
    return read?.serves === true ? '' : 'nothing is served';
}

function property(path: string): Property {
    const found = recipes.properties().find((one) => one.path === path);
    if (found === undefined) {
        throw new TypeError(`no property ${path}`);
    }
    return found;
}

const hot = 'kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: high\ntags: [winter]\n';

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
        const [, , refusals] = recipes.parse('soup.yaml', given);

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
        const [, , refusals] = recipes.parse('soup.yaml', given);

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

    test.each(['Soup', '[a, list]', '{deep: {deeper: 1}}', 'true'])(
        'testARetiredKeyIsWordsAndABindingIsWhole: whatever is held under a retired key, %s',
        (held) => {
            // Given - a recipe that writes a retired key, holding anything
            const [, , refusals] = recipes.parse(
                'soup.yaml',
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
        const [, , below] = recipes.parse(
            'soup.yaml',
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

    test.each([
        ['a fire that is lit as asked', 'heat', hot, lit('high'), []],
        [
            'a run that sees nothing',
            'heat',
            hot,
            () => '',
            [
                'its run stays green without `heat`: claimed, not exercised',
                'its run stays green with each value at `heat` swapped for the next word of `low`, `high`: claimed, not exercised',
            ],
        ],
        [
            'a run that sees a fire, never which',
            'heat',
            hot,
            anyFire,
            [
                'its run stays green with each value at `heat` swapped for the next word of `low`, `high`: claimed, not exercised',
            ],
        ],
        [
            'a default the run cannot tell from its absence',
            'serves',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\nserves: true\n',
            served,
            ['its run stays green without `serves`: claimed, not exercised'],
        ],
        [
            'a run red on its own document',
            'heat',
            hot,
            lit('low'),
            ['its run is red on its own document: the fire is `high`, where `low` was asked'],
        ],
        [
            'a property its document does not write',
            'note.says',
            hot,
            lit('high'),
            ['its document does not write `note.says`'],
        ],
        [
            'a property below a list, taken out of every item',
            'steps.fry',
            'kind: recipe\nname: soup\nsteps:\n    - fry: onions\n    - fry: leeks\nheat: low\n',
            lit('low'),
            [],
        ],
    ])('testAnEffectProofBites: %s', (_does, path, document, run, says) => {
        // Given - a property, its case's document, and a run on a fake system
        const faults = bites(property(path), document, run);

        // Then - the run proves the effect only when it bites
        expect(faults).toStrictEqual(says);
    });

    test('testThePropertiesAndWhatEachOwes', () => {
        // Given - the properties of the recipe
        const listed = recipes.properties();
        const owes = Object.fromEntries(listed.map((one) => [one.path, one.owes]));

        // Then - each path owes every proof its shape owes
        expect(listed).toHaveLength(10);
        expect({
            '': owes[''],
            heat: owes.heat,
            name: owes.name,
            'note.says': owes['note.says'],
            serves: owes.serves,
            steps: owes.steps,
            'steps.boil': owes['steps.boil'],
            tags: owes.tags,
        }).toStrictEqual({
            '': [
                'no-kind',
                'other-kind',
                'unknown-key',
                'rule.hot-says-why',
                'retired.title',
                'retired.steps.roast',
            ],
            heat: [
                'accepted',
                'wrong-type',
                'absent',
                'word.low',
                'word.high',
                'no-word',
                'effect',
            ],
            name: ['accepted', 'wrong-type', 'missing', 'does-not-fit'],
            'note.says': ['accepted', 'wrong-type', 'missing', 'empty-text'],
            serves: ['accepted', 'wrong-type', 'default'],
            steps: [
                'accepted',
                'wrong-type',
                'missing',
                'one',
                'too-few',
                'unknown-key',
                'none.way',
                'two.way',
                'effect',
            ],
            'steps.boil': ['accepted', 'wrong-type', 'absent', 'effect'],
            tags: ['accepted', 'wrong-type', 'absent', 'one', 'empty', 'twice', 'empty-text'],
        });
    });

    test.each([
        [
            'heat',
            'word.low',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: low\n',
            '',
        ],
        [
            'heat',
            'word.high',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: low\n',
            '`word.high` is proved by a document that writes `high` at `heat`',
        ],
        ['heat', 'absent', 'kind: recipe\nname: soup\nsteps:\n    - boil: water\n', ''],
        ['heat', 'no-word', 'kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: hi\n', ''],
        [
            'heat',
            'no-word',
            'kind: recipe\nname: Soup\nsteps:\n    - boil: water\n',
            '`no-word` is proved by a document refused under that rule at `heat`, and this one is not',
        ],
        [
            'steps',
            'two.way',
            'kind: recipe\nname: soup\nsteps:\n    - {boil: water, fry: onions}\n',
            '',
        ],
        ['steps', 'one', 'kind: recipe\nname: soup\nsteps:\n    - boil: water\n', ''],
        [
            'steps',
            'accepted',
            'kind: recipe\nname: Soup\nsteps:\n    - boil: water\n',
            '`accepted` is proved by a document that is read whole, and this one is refused: `name` is not lowercase letters',
        ],
        [
            'steps',
            'effect',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\n',
            '`effect` is proved on a system, never by a document alone',
        ],
        [
            'name',
            'twice',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\n',
            '`name` owes no `twice`',
        ],
    ])('testThePropertiesAndWhatEachOwes: %s %s', (path, obligation, given, refused) => {
        // Given - a claim of a case and the document it is proved by
        const [root, refusals] = recipes.judge('soup.yaml', given);

        // Then - the claim is a proof only when the document exercises it
        expect(exercises(property(path), obligation, root, refusals)).toBe(refused);
    });
});
