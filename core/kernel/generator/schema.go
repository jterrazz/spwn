package generator

import (
	"bytes"
	"encoding/json"
	"slices"
	"strings"

	"spwn.sh/core/kernel/schema"
)

// value: the JSON Schema of a document, written from its description: what an editor completes and checks a file
// with, and what a validator that knows nothing of this program judges it by.
// invariant: it says the structure alone: a rule across keys is named under `x-spwn-rules` and stays in the code
// that owns it, so the schema accepts every document the reading accepts, and more only by those rules.
func JSONSchema(d schema.Described) string {
	root := structure(d.Describe())
	root["$schema"] = "https://json-schema.org/draft/2020-12/schema"
	root["title"] = d.Named()
	root["properties"].(map[string]any)["kind"] = map[string]any{"const": d.Named()}
	root["required"] = append([]any{"kind"}, root["required"].([]any)...)
	var b strings.Builder
	written(&b, root, "")
	return b.String() + "\n"
}

func structure(s schema.Shape) map[string]any {
	switch s.Form {
	case "yes-or-no":
		return map[string]any{"type": "boolean"}
	case "word":
		words := make([]any, len(s.Words))
		for i, word := range s.Words {
			words[i] = word.Value
		}
		return map[string]any{"type": "string", "enum": words}
	case "list":
		list := map[string]any{"type": "array", "items": structure(*s.Of)}
		for _, limit := range s.Limits {
			switch limit.Rule {
			case "too-few":
				list["minItems"] = limit.Min
			case "twice":
				list["uniqueItems"] = true
			}
		}
		return list
	case "object":
		properties, required := map[string]any{}, []any{}
		for _, field := range s.Fields {
			property := structure(field.Shape)
			property["description"] = field.Says
			property["x-spwn-role"] = field.Role.String()
			if field.Presence == schema.Fallback {
				property["default"] = field.Default == "true"
			}
			if field.Presence == schema.Always {
				required = append(required, field.Key)
			}
			properties[field.Key] = property
		}
		object := map[string]any{"type": "object", "description": s.Says, "additionalProperties": false, "properties": properties, "required": required}
		var groups, rules []any
		for _, group := range s.Groups {
			arms := make([]any, len(group.Arms))
			for i, arm := range group.Arms {
				arms[i] = map[string]any{"required": []any{arm}}
			}
			groups = append(groups, map[string]any{"oneOf": arms})
		}
		for _, rule := range s.Rules {
			rules = append(rules, rule.ID)
		}
		if groups != nil {
			object["allOf"] = groups
		}
		if rules != nil {
			object["x-spwn-rules"] = rules
		}
		return object
	}
	text := map[string]any{"type": "string"}
	for _, limit := range s.Limits {
		switch limit.Rule {
		case "does-not-fit":
			text["pattern"] = limit.Pattern
		case "empty-text":
			text["minLength"] = limit.Min
		}
	}
	return text
}

// invariant: the text is the one a formatter leaves: keys in the order of the alphabet, an object one key a line, a
// list of plain values on one line and a list of objects one a line.
func written(b *strings.Builder, value any, indent string) {
	switch value := value.(type) {
	case map[string]any:
		if len(value) == 0 {
			b.WriteString("{}")
			return
		}
		b.WriteString("{\n")
		keys := make([]string, 0, len(value))
		for key := range value {
			keys = append(keys, key)
		}
		slices.Sort(keys)
		for i, key := range keys {
			b.WriteString(indent + "    " + quoted(key) + ": ")
			written(b, value[key], indent+"    ")
			if i < len(keys)-1 {
				b.WriteString(",")
			}
			b.WriteString("\n")
		}
		b.WriteString(indent + "}")
	case []any:
		plain := !slices.ContainsFunc(value, func(item any) bool { _, nested := item.(map[string]any); return nested })
		b.WriteString("[")
		for i, item := range value {
			switch {
			case !plain:
				b.WriteString("\n" + indent + "    ")
			case i > 0:
				b.WriteString(" ")
			}
			written(b, item, indent+"    ")
			if i < len(value)-1 {
				b.WriteString(",")
			}
		}
		if !plain {
			b.WriteString("\n" + indent)
		}
		b.WriteString("]")
	default:
		b.WriteString(quoted(value))
	}
}

func quoted(value any) string {
	var b bytes.Buffer
	encoder := json.NewEncoder(&b)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(value)
	return strings.TrimSuffix(b.String(), "\n")
}
