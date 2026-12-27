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
const room = map(word, word);
const shade = object('a shade', 'What covers a lamp.', {
    colour: required(word, 'Its colour.', label),
    torn: defaulted(bool(), false, 'Whether it is torn.', label),
});

const shades = list(shade);
const stands = list(word, orOne());
const light = enumOf(
    { says: 'a warm light', value: 'warm' },
    { says: 'a cold light', value: 'cold' },
);
const tones = list(light, atLeast(1), unique());
const named = string(nonEmpty());
// value: a document of every form, limit and presence a description has, none said twice.
const lamp = object(
    'a lamp',
    'What lights a room.',
    {
        name: required(named, 'Its name.', label),
        oil: arm(fuel, word, 'The oil it burns.', effect),
        places: optional(room, 'Where it stands, by room.', label),
        shades: optional(shades, 'What covers it.', label),
        stands: optional(stands, 'What it stands on.', label),
        tones: optional(tones, 'The lights it gives.', label),
        wick: arm(fuel, word, 'The wick it burns.', effect),
    },
    rule('own-name', 'name', (read) => (read.name === 'lamp' ? 'a lamp has a name' : '')),
);
const lamps = new Document({ kind: 'lamp', root: lamp });

const whole = {
    kind: 'lamp',
    name: 'one',
    oil: 'olive',
    places: { hall: 'table' },
    shades: [{ colour: 'red', torn: true }],
    stands: ['foot', 'arm'],
    tones: ['warm', 'cold'],
};
const wicked = { kind: 'lamp', name: 'one', wick: 'wax' };
const near = [whole, wicked].flatMap((one) => [one, ...around(one)]);

function schemaOf(described: Document<unknown>): unknown {
    const schema: unknown = JSON.parse(jsonSchema(described));
    return schema;
}

describe('generator', () => {
    test('a judge that knows JSON Schema alone and the reading say the same of every document one change away', () => {
        // Given - a document of every form, and every one a change away

        // Then - both accept some and refuse some, and none is judged otherwise
        const said = new Set(near.map((one) => structural(lamps, one)));
        expect(said).toStrictEqual(new Set([true, false]));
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
        const schema = schemaOf(lamps);
        const shown = new Map(
            weakened(schema).map(([where, less]) => [where, witness(lamps, less, near)]),
        );

        // Then - each has its witness, but where the rest already says it
        const silent = {
            '/properties/places/propertyNames/type': 'a name of a map is always a text',
            '/properties/tones/items/type': 'every tone listed is a text',
            '/type': 'only maps of keys are judged',
        };
        const unseen = [...shown].filter(([, one]) => one === undefined).map(([where]) => where);
        expect(unseen.toSorted()).toStrictEqual(Object.keys(silent));
        expect(shown.size).toBeGreaterThan(30);

        // Then - each witness is the document with the one thing the schema stopped saying, and nothing beside
        const fueled = { kind: 'lamp', name: 'one', oil: 'olive' };
        const smallest = [
            '/required/name',
            '/allOf/0/oneOf',
            '/properties/tones/uniqueItems',
            '/properties/places/propertyNames/pattern',
        ].map((where) => shown.get(where));
        expect(smallest).toStrictEqual([
            { kind: 'lamp', wick: 'wax' },
            { kind: 'lamp', name: 'one' },
            { ...fueled, tones: ['warm', 'warm'] },
            { ...fueled, places: { '~ !': 'table' } },
        ]);
    });

    test('a schema that says one thing more is caught too', () => {
        // Given - a schema that requires a key the reading lets go
        const schema = schemaOf(lamps);
        const more = { allOf: [schema, { required: ['tones'] }] };

        // Then - the smallest document with every required key and no such one shows it
        expect(witness(lamps, more, near)).toStrictEqual(wicked);
    });
});
