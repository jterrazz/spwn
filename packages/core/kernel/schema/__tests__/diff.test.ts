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
const lamp = object('a lamp');
const optionalTo = key('to', text(), sometimes);
const requiredTo = key('to', text(), always);
const listed = shape('list', { of: shape('text') });
const boil = key('boil', object('a boil'), sometimes);
const fry = key('fry', object('a fry'), sometimes);
const heat = key('heat', text(), always);
const heated = key('boil', object('a boil', heat), sometimes);
const boiling = shape('object', { groups: [{ arms: ['boil'], id: 'way', says: '' }] });
const either = shape('object', { groups: [{ arms: ['boil', 'fry'], id: 'way', says: '' }] });
const ruled = shape('object', { rules: [{ at: 'heat', id: 'hot-says-why' }] });
const trueByDefault = key('lit', yes, fallback, { default: 'true' });
const falseByDefault = key('lit', yes, fallback, { default: 'false' });
const reworded = text({ ...fitted, pattern: '^[a-z0-9]+$', says: '' });

type Case = {
    readonly after: Shape;
    readonly before: Shape;
    readonly newer: boolean;
    readonly older: boolean;
    readonly what: Difference;
};

const cases: readonly (readonly [string, Case])[] = [
    [
        'an optional key added',
        {
            after: object('a lamp', optionalTo),
            before: lamp,
            newer: false,
            older: true,
            what: 'key-added',
        },
    ],
    [
        'a required key added',
        {
            after: object('a lamp', requiredTo),
            before: lamp,
            newer: false,
            older: false,
            what: 'key-added',
        },
    ],
    [
        'an optional key removed',
        {
            after: lamp,
            before: object('a lamp', optionalTo),
            newer: true,
            older: false,
            what: 'key-removed',
        },
    ],
    [
        'a required key removed',
        {
            after: lamp,
            before: object('a lamp', requiredTo),
            newer: false,
            older: false,
            what: 'key-removed',
        },
    ],
    [
        'a text become a list',
        {
            after: object('a lamp', key('to', listed, always)),
            before: object('a lamp', requiredTo),
            newer: false,
            older: false,
            what: 'form',
        },
    ],
    [
        'a key made required',
        {
            after: object('a lamp', requiredTo),
            before: object('a lamp', optionalTo),
            newer: true,
            older: false,
            what: 'made-required',
        },
    ],
    [
        'a key made optional',
        {
            after: object('a lamp', optionalTo),
            before: object('a lamp', requiredTo),
            newer: false,
            older: true,
            what: 'made-optional',
        },
    ],
    [
        'a word added',
        {
            after: word('low', 'high'),
            before: word('low'),
            newer: false,
            older: true,
            what: 'word-added',
        },
    ],
    [
        'a word removed',
        {
            after: word('low'),
            before: word('low', 'high'),
            newer: true,
            older: false,
            what: 'word-removed',
        },
    ],
    [
        'a pattern added',
        { after: text(fitted), before: text(), newer: true, older: false, what: 'limit-added' },
    ],
    [
        'a pattern removed',
        { after: text(), before: text(fitted), newer: false, older: true, what: 'limit-removed' },
    ],
    [
        'a pattern changed',
        {
            after: reworded,
            before: text(fitted),
            newer: false,
            older: false,
            what: 'limit-changed',
        },
    ],
    [
        'an arm added',
        { after: either, before: boiling, newer: false, older: true, what: 'arm-added' },
    ],
    [
        'an arm removed',
        { after: boiling, before: either, newer: true, older: false, what: 'arm-removed' },
    ],
    [
        'a rule added',
        {
            after: ruled,
            before: shape('object'),
            newer: true,
            older: false,
            what: 'rule-added',
        },
    ],
    [
        'a rule removed',
        {
            after: shape('object'),
            before: ruled,
            newer: false,
            older: true,
            what: 'rule-removed',
        },
    ],
    [
        'a variant added',
        {
            after: shape('one-of', { fields: [boil, fry] }),
            before: shape('one-of', { fields: [boil] }),
            newer: false,
            older: true,
            what: 'variant-added',
        },
    ],
    [
        'a variant removed',
        {
            after: shape('one-of', { fields: [boil] }),
            before: shape('one-of', { fields: [boil, fry] }),
            newer: true,
            older: false,
            what: 'variant-removed',
        },
    ],
    [
        "a variant's key added",
        {
            after: shape('one-of', { fields: [heated] }),
            before: shape('one-of', { fields: [boil] }),
            newer: false,
            older: false,
            what: 'key-added',
        },
    ],
    [
        'a default changed',
        {
            after: object('a lamp', falseByDefault),
            before: object('a lamp', trueByDefault),
            newer: false,
            older: false,
            what: 'default',
        },
    ],
];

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

    test.each(cases)('testEachChangeSaysWhatItDoesToADocumentOfEitherSide: %s', (_does, given) => {
        // Given - two descriptions that differ by one thing
        const changes = diff(given.before, given.after);

        // Then - one change, classified in both directions, breaking unless both sides still read
        expect(changes.map((one) => [one.what, one.older, one.newer, breaks(one)])).toStrictEqual([
            [given.what, given.older, given.newer, !(given.older && given.newer)],
        ]);
    });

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
