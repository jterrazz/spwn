import {
    arm,
    atLeast,
    bool,
    defaulted,
    Document,
    effect,
    enumOf,
    exactlyOne,
    label,
    list,
    map,
    nonEmpty,
    object,
    optional,
    orOne,
    pattern,
    required,
    rule,
    string,
    unique,
} from '../../schema/schema.ts';
import { jsonSchema } from '../generator.ts';
import { around, structural, witness } from './__setup__/around.ts';
import { accepts, weakened } from './__setup__/judge.ts';

const fuel = exactlyOne('fuel', 'burns one thing, `oil` or a `wick`');
const word = string(pattern('^[a-z]+$', 'lowercase letters'));
const shade = object('a shade', 'What covers a lamp.', {
    colour: required(word, 'Its colour.', label),
    torn: defaulted(bool(), false, 'Whether it is torn.', label),
});

// value: a document of every form, limit and presence a description has, none said twice.
const lamps = new Document({
    kind: 'lamp',
    root: object(
        'a lamp',
        'What lights a room.',
        {
            name: required(string(nonEmpty()), 'Its name.', label),
            oil: arm(fuel, word, 'The oil it burns.', effect),
            places: optional(map(word, word), 'Where it stands, by room.', label),
            shades: optional(list(shade), 'What covers it.', label),
            stands: optional(list(word, orOne()), 'What it stands on.', label),
            tones: optional(
                list(
                    enumOf(
                        { says: 'a warm light', value: 'warm' },
                        { says: 'a cold light', value: 'cold' },
                    ),
                    atLeast(1),
                    unique(),
                ),
                'The lights it gives.',
                label,
            ),
            wick: arm(fuel, word, 'The wick it burns.', effect),
        },
        rule('own-name', 'name', (read) => (read.name === 'lamp' ? 'a lamp has a name' : '')),
    ),
});

const whole = {
    kind: 'lamp',
    name: 'one',
    oil: 'olive',
    places: { hall: 'table' },
    shades: [{ colour: 'red', torn: true }],
    stands: ['foot', 'arm'],
    tones: ['warm', 'cold'],
};
const near = [whole, ...around(whole)];

function schemaOf(described: Document<unknown>): unknown {
    const schema: unknown = JSON.parse(jsonSchema(described));
    return schema;
}

describe('judged', () => {
    test('a judge that knows JSON Schema alone and the reading say the same of every document one change away', () => {
        // Given - a document of every form, and every one a change away

        // Then - both accept some and refuse some, and none is judged otherwise
        expect([true, false].map((said) => near.some((one) => structural(lamps, one) === said)))
            .toStrictEqual([true, true]);
        expect(witness(lamps, schemaOf(lamps), near)).toBeUndefined();
    });

    test('a rule across keys is named by the schema and refused by the reading alone', () => {
        // Given - a document whole in its structure, which breaks the rule
        const broken = { ...whole, name: 'lamp' };

        // Then - the schema accepts it, and the reading refuses it by the rule alone
        const [, refusals] = lamps.judge('broken.yaml', JSON.stringify(broken));
        expect(accepts(schemaOf(lamps), broken)).toBe(true);
        expect(refusals.list.map((one) => one.rule)).toStrictEqual(['rule.own-name']);
    });

    test('a schema that says any one thing less is caught, by the smallest document that shows it', () => {
        // Given - each schema that says one thing less
        const caught = weakened(schemaOf(lamps)).map(([where, schema]) => [
            where,
            JSON.stringify(witness(lamps, schema, near)),
        ]);

        // Then - each has its witness, and none smaller shows it
        expect(Object.fromEntries(caught)).toMatchInlineSnapshot();
    });

    test('a schema that says one thing more is caught too', () => {
        // Given - a schema that requires a key the reading lets go
        const schema = schemaOf(lamps);
        const more = { allOf: [schema, { required: ['tones'] }] };

        // Then - the smallest document with every required key and no such one shows it
        expect(witness(lamps, more, near)).toStrictEqual({ kind: 'lamp', name: '~ !', oil: 'a' });
    });
});
