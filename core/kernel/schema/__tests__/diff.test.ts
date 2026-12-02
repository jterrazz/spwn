import { always, breaks, diff, fallback, report, sometimes } from '../schema.ts';
import type { Difference, Field, Limit, Presence, Shape } from '../schema.ts';
import { recipes } from './__setup__/recipes.ts';

function shape(form: string, given: Partial<Shape> = {}): Shape {
    return {
        fields: [],
        form,
        groups: [],
        limits: [],
        noun: '',
        of: null,
        rules: [],
        says: '',
        words: [],
        ...given,
    };
}

function text(...limits: readonly Limit[]): Shape {
    return shape('text', { limits });
}

function object(noun: string, ...fields: readonly Field[]): Shape {
    return shape('object', { fields, noun, says: `What ${noun} is.` });
}

function key(name: string, held: Shape, presence: Presence, given: Partial<Field> = {}): Field {
    return {
        default: '',
        group: '',
        key: name,
        presence,
        role: 0,
        says: `The ${name}.`,
        shape: held,
        ...given,
    };
}

function word(...words: readonly string[]): Shape {
    return shape('word', { words: words.map((value) => ({ says: `the word ${value}`, value })) });
}

const fitted: Limit = { min: 0, pattern: '^[a-z]+$', rule: 'does-not-fit', says: 'lowercase' };
const yes = shape('yes-or-no');

describe('diff', () => {
    test('testAWordingOrAnOrderChangesNothing', () => {
        // Given - a description reworded, renamed and reordered, and the recipe against itself
        const before = object('a lamp', key('name', text(), always), key('lit', yes, sometimes));
        const after = object(
            'a light',
            key('lit', yes, sometimes, { role: 2, says: 'Whether it shines.' }),
            key('name', text(), always),
        );

        // Then - nothing a document can write changed
        expect([
            diff(before, { ...after, says: 'Something else entirely.' }),
            diff(recipes.describe(), recipes.describe()),
        ]).toStrictEqual([[], []]);
    });

    test.each([
        [
            'an optional key added',
            object('a lamp'),
            object('a lamp', key('to', text(), sometimes)),
            'key-added',
            true,
            false,
        ],
        [
            'a required key added',
            object('a lamp'),
            object('a lamp', key('to', text(), always)),
            'key-added',
            false,
            false,
        ],
        [
            'an optional key removed',
            object('a lamp', key('to', text(), sometimes)),
            object('a lamp'),
            'key-removed',
            false,
            true,
        ],
        [
            'a required key removed',
            object('a lamp', key('to', text(), always)),
            object('a lamp'),
            'key-removed',
            false,
            false,
        ],
        [
            'a text become a list',
            object('a lamp', key('to', text(), always)),
            object('a lamp', key('to', shape('list', { of: shape('text') }), always)),
            'form',
            false,
            false,
        ],
        [
            'a key made required',
            object('a lamp', key('to', text(), sometimes)),
            object('a lamp', key('to', text(), always)),
            'made-required',
            false,
            true,
        ],
        [
            'a key made optional',
            object('a lamp', key('to', text(), always)),
            object('a lamp', key('to', text(), sometimes)),
            'made-optional',
            true,
            false,
        ],
        ['a word added', word('low'), word('low', 'high'), 'word-added', true, false],
        ['a word removed', word('low', 'high'), word('low'), 'word-removed', false, true],
        ['a pattern added', text(), text(fitted), 'limit-added', false, true],
        ['a pattern removed', text(fitted), text(), 'limit-removed', true, false],
        [
            'a pattern changed',
            text(fitted),
            text({ ...fitted, pattern: '^[a-z0-9]+$', says: '' }),
            'limit-changed',
            false,
            false,
        ],
        [
            'an arm added',
            shape('object', { groups: [{ arms: ['boil'], id: 'way', says: '' }] }),
            shape('object', { groups: [{ arms: ['boil', 'fry'], id: 'way', says: '' }] }),
            'arm-added',
            true,
            false,
        ],
        [
            'an arm removed',
            shape('object', { groups: [{ arms: ['boil', 'fry'], id: 'way', says: '' }] }),
            shape('object', { groups: [{ arms: ['boil'], id: 'way', says: '' }] }),
            'arm-removed',
            false,
            true,
        ],
        [
            'a rule added',
            shape('object'),
            shape('object', { rules: [{ at: 'heat', id: 'hot-says-why' }] }),
            'rule-added',
            false,
            true,
        ],
        [
            'a rule removed',
            shape('object', { rules: [{ at: 'heat', id: 'hot-says-why' }] }),
            shape('object'),
            'rule-removed',
            true,
            false,
        ],
        [
            'a variant added',
            shape('one-of', { fields: [key('boil', object('a boil'), sometimes)] }),
            shape('one-of', {
                fields: [
                    key('boil', object('a boil'), sometimes),
                    key('fry', object('a fry'), sometimes),
                ],
            }),
            'variant-added',
            true,
            false,
        ],
        [
            'a variant removed',
            shape('one-of', {
                fields: [
                    key('boil', object('a boil'), sometimes),
                    key('fry', object('a fry'), sometimes),
                ],
            }),
            shape('one-of', { fields: [key('boil', object('a boil'), sometimes)] }),
            'variant-removed',
            false,
            true,
        ],
        [
            "a variant's key added",
            shape('one-of', { fields: [key('boil', object('a boil'), sometimes)] }),
            shape('one-of', {
                fields: [key('boil', object('a boil', key('heat', text(), always)), sometimes)],
            }),
            'key-added',
            false,
            false,
        ],
        [
            'a default changed',
            object('a lamp', key('lit', yes, fallback, { default: 'true' })),
            object('a lamp', key('lit', yes, fallback, { default: 'false' })),
            'default',
            false,
            false,
        ],
    ] as const satisfies readonly (readonly [
        string,
        Shape,
        Shape,
        Difference,
        boolean,
        boolean,
    ])[])(
        'testEachChangeSaysWhatItDoesToADocumentOfEitherSide: %s',
        (_does, before, after, what, older, newer) => {
            // Given - two descriptions that differ by one thing
            const changes = diff(before, after);

            // Then - one change, classified in both directions, breaking unless both sides still read
            expect(
                changes.map((one) => [one.what, one.older, one.newer, breaks(one)]),
            ).toStrictEqual([[what, older, newer, !(older && newer)]]);
        },
    );

    test('testTheChangeReportSaysEveryChangeAtItsPath', () => {
        // Given - the recipe, with a key added below its steps and a word taken from its fire
        const before = recipes.describe();
        const fields = before.fields.map((one) => {
            if (one.key === 'steps' && one.shape.of !== null) {
                const steps = {
                    ...one.shape.of,
                    fields: [...one.shape.of.fields, key('time', text(), sometimes)],
                };
                return { ...one, shape: { ...one.shape, of: steps } };
            }
            return one.key === 'heat'
                ? { ...one, shape: { ...one.shape, words: one.shape.words.slice(0, 1) } }
                : one;
        });

        // Then - the report says each change at its path, and two equal descriptions say so in one line
        expect(report(diff(before, { ...before, fields }))).toBe(
            [
                '2 changes, 2 breaking',
                '- `heat` no longer takes the word `high`: a document written before is refused after; one written after is read before',
                '- `steps.time` is added, text, optional: a document written before is read after; one written after is refused before',
                '',
            ].join('\n'),
        );
        expect(report([])).toBe('no change\n');
    });
});
