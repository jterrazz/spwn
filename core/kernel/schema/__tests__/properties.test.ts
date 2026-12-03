import { exercises } from '../schema.ts';
import { property } from './__setup__/property.ts';
import { recipes } from './__setup__/recipes.ts';

describe('properties', () => {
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
    ])('testThePropertiesAndWhatEachOwes: %s %s (case %#)', (path, obligation, given, refused) => {
        // Given - a claim of a case and the document it is proved by
        const [root, refusals] = recipes.judge('soup.yaml', given);

        // Then - the claim is a proof only when the document exercises it
        expect(exercises(property(path), obligation, root, refusals)).toBe(refused);
    });
});
