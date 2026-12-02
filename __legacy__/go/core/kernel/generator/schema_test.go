package generator_test

import (
	"testing"

	"spwn.sh/core/kernel/generator"
	"spwn.sh/core/kernel/schema"
)

type lamp struct {
	Name  string
	Lit   bool
	Tones []string
	Oil   string
	Wick  string
}

var lamps = schema.Document[lamp]{Kind: "lamp", Address: "docs/lamps.md", Root: schema.Object("a lamp", "What lights a room.",
	func(l *lamp, f *schema.Fields) {
		schema.Required(f, "name", &l.Name, schema.String(schema.Pattern(`^[a-z]+$`, "lowercase letters"), schema.NonEmpty()), "Its name.", schema.Label)
		schema.Defaulted(f, "lit", &l.Lit, schema.Bool(), false, "Whether it is lit.", schema.Effect)
		schema.Optional(f, "tones", &l.Tones, schema.List(schema.Enum(schema.Word[string]{Value: "warm", Says: "a warm light"}, schema.Word[string]{Value: "cold", Says: "a cold light"}), schema.AtLeast(1), schema.Unique()), "The lights it gives.", schema.Label)
		fuel := schema.ExactlyOne(f, "fuel", "burns one thing, `oil` or a `wick`")
		schema.Arm(f, fuel, "oil", &l.Oil, schema.String(), "The oil it burns.", schema.Effect)
		schema.Arm(f, fuel, "wick", &l.Wick, schema.String(), "The wick it burns.", schema.Effect)
	},
	schema.Rule("lit-is-named", "lit", func(lamp) string { return "" }),
)}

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
`

func TestTheJSONSchemaIsWrittenFromTheDescription(t *testing.T) {
	if got := generator.JSONSchema(lamps); got != lampSchema {
		t.Errorf("got:\n%s", got)
	}
}
