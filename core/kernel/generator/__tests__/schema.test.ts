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
    nonEmpty,
    object,
    optional,
    pattern,
    required,
    rule,
    string,
    unique,
} from '../../schema/schema.ts';
import { jsonSchema } from '../generator.ts';

const fuel = exactlyOne('fuel', 'burns one thing, `oil` or a `wick`');
const named = string(pattern('^[a-z]+$', 'lowercase letters'), nonEmpty());
const warm = { says: 'a warm light', value: 'warm' };
const cold = { says: 'a cold light', value: 'cold' };
const tones = list(enumOf(warm, cold), atLeast(1), unique());

const lamp = object(
    'a lamp',
    'What lights a room.',
    {
        lit: defaulted(bool(), false, 'Whether it is lit.', effect),
        name: required(named, 'Its name.', label),
        oil: arm(fuel, string(), 'The oil it burns.', effect),
        tones: optional(tones, 'The lights it gives.', label),
        wick: arm(fuel, string(), 'The wick it burns.', effect),
    },
    rule('lit-is-named', 'lit', () => ''),
);

const lamps = new Document({ address: 'docs/lamps.md', kind: 'lamp', root: lamp });

const lampSchema = `{
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "additionalProperties": false,
    "allOf": [
        {
            "oneOf": [
                {
                    "required": ["oil"]
                },
                {
                    "required": ["wick"]
                }
            ]
        }
    ],
    "description": "What lights a room.",
    "properties": {
        "kind": {
            "const": "lamp"
        },
        "lit": {
            "default": false,
            "description": "Whether it is lit.",
            "type": "boolean",
            "x-spwn-role": "effect"
        },
        "name": {
            "description": "Its name.",
            "minLength": 1,
            "pattern": "^[a-z]+$",
            "type": "string",
            "x-spwn-role": "label"
        },
        "oil": {
            "description": "The oil it burns.",
            "type": "string",
            "x-spwn-role": "effect"
        },
        "tones": {
            "description": "The lights it gives.",
            "items": {
                "enum": ["warm", "cold"],
                "type": "string"
            },
            "minItems": 1,
            "type": "array",
            "uniqueItems": true,
            "x-spwn-role": "label"
        },
        "wick": {
            "description": "The wick it burns.",
            "type": "string",
            "x-spwn-role": "effect"
        }
    },
    "required": ["kind", "name"],
    "title": "lamp",
    "type": "object",
    "x-spwn-rules": ["lit-is-named"]
}
`;

describe('schema', () => {
    test('testTheJSONSchemaIsWrittenFromTheDescription', () => {
        // Given - a document of one kind, with a word list, a pattern, a group of arms and a rule

        // Then - its JSON Schema is written from its description, as a formatter leaves it
        expect(jsonSchema(lamps)).toBe(lampSchema);
    });
});
