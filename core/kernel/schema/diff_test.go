package schema_test

import (
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/kernel/schema"
)

func text(limits ...schema.Limit) schema.Shape { return schema.Shape{Form: "text", Limits: limits} }

func object(noun string, fields ...schema.Field) schema.Shape {
	return schema.Shape{Form: "object", Noun: noun, Says: "What " + noun + " is.", Fields: fields}
}

func key(name string, shape schema.Shape, presence schema.Presence) schema.Field {
	return schema.Field{Key: name, Shape: shape, Presence: presence, Says: "The " + name + "."}
}

// invariant: a description reworded, renamed or reordered is the same description: nothing a document can write
// changed, so no change is found.
func TestAWordingOrAnOrderChangesNothing(t *testing.T) {
	before := object("a lamp", key("name", text(), schema.Always), key("lit", schema.Shape{Form: "yes-or-no"}, schema.Sometimes))
	after := object("a light", key("lit", schema.Shape{Form: "yes-or-no"}, schema.Sometimes), key("name", text(), schema.Always))
	after.Says, after.Fields[0].Says, after.Fields[0].Role = "Something else entirely.", "Whether it shines.", schema.Effect
	if changes := schema.Diff(before, after); len(changes) != 0 {
		t.Errorf("a reworded description differs by %v", changes)
	}
	if changes := schema.Diff(recipes.Describe(), recipes.Describe()); len(changes) != 0 {
		t.Errorf("a description differs from itself by %v", changes)
	}
}

// invariant: each difference is classified in both directions: whether a document written for the description before
// is still read by the one after, and whether one written after is read before.
func TestEachChangeSaysWhatItDoesToADocumentOfEitherSide(t *testing.T) {
	word := func(words ...string) schema.Shape {
		s := schema.Shape{Form: "word"}
		for _, w := range words {
			s.Words = append(s.Words, schema.Meaning{Value: w, Says: "the word " + w})
		}
		return s
	}
	fitted := schema.Limit{Rule: "does-not-fit", Says: "lowercase", Pattern: `^[a-z]+$`}
	for _, c := range []struct {
		does          string
		before, after schema.Shape
		what          schema.Difference
		older, newer  bool
	}{
		{"an optional key added", object("a lamp"), object("a lamp", key("to", text(), schema.Sometimes)), schema.KeyAdded, true, false},
		{"a required key added", object("a lamp"), object("a lamp", key("to", text(), schema.Always)), schema.KeyAdded, false, false},
		{"an optional key removed", object("a lamp", key("to", text(), schema.Sometimes)), object("a lamp"), schema.KeyRemoved, false, true},
		{"a required key removed", object("a lamp", key("to", text(), schema.Always)), object("a lamp"), schema.KeyRemoved, false, false},
		{"a text become a list", object("a lamp", key("to", text(), schema.Always)), object("a lamp", key("to", schema.Shape{Form: "list", Of: &schema.Shape{Form: "text"}}, schema.Always)), schema.FormChanged, false, false},
		{"a key made required", object("a lamp", key("to", text(), schema.Sometimes)), object("a lamp", key("to", text(), schema.Always)), schema.MadeRequired, false, true},
		{"a key made optional", object("a lamp", key("to", text(), schema.Always)), object("a lamp", key("to", text(), schema.Sometimes)), schema.MadeOptional, true, false},
		{"a word added", word("low"), word("low", "high"), schema.WordAdded, true, false},
		{"a word removed", word("low", "high"), word("low"), schema.WordRemoved, false, true},
		{"a pattern added", text(), text(fitted), schema.LimitAdded, false, true},
		{"a pattern removed", text(fitted), text(), schema.LimitRemoved, true, false},
		{"a pattern changed", text(fitted), text(schema.Limit{Rule: "does-not-fit", Pattern: `^[a-z0-9]+$`}), schema.LimitChanged, false, false},
		{"an arm added", schema.Shape{Form: "object", Groups: []schema.Choice{{ID: "way", Arms: []string{"boil"}}}}, schema.Shape{Form: "object", Groups: []schema.Choice{{ID: "way", Arms: []string{"boil", "fry"}}}}, schema.ArmAdded, true, false},
		{"an arm removed", schema.Shape{Form: "object", Groups: []schema.Choice{{ID: "way", Arms: []string{"boil", "fry"}}}}, schema.Shape{Form: "object", Groups: []schema.Choice{{ID: "way", Arms: []string{"boil"}}}}, schema.ArmRemoved, false, true},
		{"a rule added", schema.Shape{Form: "object"}, schema.Shape{Form: "object", Rules: []schema.Across{{ID: "hot-says-why", At: "heat"}}}, schema.RuleAdded, false, true},
		{"a rule removed", schema.Shape{Form: "object", Rules: []schema.Across{{ID: "hot-says-why", At: "heat"}}}, schema.Shape{Form: "object"}, schema.RuleRemoved, true, false},
		{"a variant added", schema.Shape{Form: "one-of", Fields: []schema.Field{key("boil", object("a boil"), schema.Sometimes)}}, schema.Shape{Form: "one-of", Fields: []schema.Field{key("boil", object("a boil"), schema.Sometimes), key("fry", object("a fry"), schema.Sometimes)}}, schema.VariantAdded, true, false},
		{"a variant removed", schema.Shape{Form: "one-of", Fields: []schema.Field{key("boil", object("a boil"), schema.Sometimes), key("fry", object("a fry"), schema.Sometimes)}}, schema.Shape{Form: "one-of", Fields: []schema.Field{key("boil", object("a boil"), schema.Sometimes)}}, schema.VariantRemoved, false, true},
		{"a variant's key added", schema.Shape{Form: "one-of", Fields: []schema.Field{key("boil", object("a boil"), schema.Sometimes)}}, schema.Shape{Form: "one-of", Fields: []schema.Field{key("boil", object("a boil", key("heat", text(), schema.Always)), schema.Sometimes)}}, schema.KeyAdded, false, false},
		{"a default changed", object("a lamp", schema.Field{Key: "lit", Shape: schema.Shape{Form: "yes-or-no"}, Presence: schema.Fallback, Default: "true"}), object("a lamp", schema.Field{Key: "lit", Shape: schema.Shape{Form: "yes-or-no"}, Presence: schema.Fallback, Default: "false"}), schema.DefaultChanged, false, false},
	} {
		changes := schema.Diff(c.before, c.after)
		if len(changes) != 1 || changes[0].What != c.what || changes[0].Older != c.older || changes[0].Newer != c.newer {
			t.Errorf("%s: got %+v, want one %s, older read %v, newer read %v", c.does, changes, c.what, c.older, c.newer)
			continue
		}
		if changes[0].Breaks() == (c.older && c.newer) {
			t.Errorf("%s: breaks is %v", c.does, changes[0].Breaks())
		}
	}
}

// invariant: a change deep in a document is found at its path of keys, lists opened, and the report says each change
// with what it does to a document of either side.
func TestTheChangeReportSaysEveryChangeAtItsPath(t *testing.T) {
	before := recipes.Describe()
	after := recipes.Describe()
	steps := *after.Fields[2].Shape.Of
	steps.Fields = append(slices.Clone(steps.Fields), key("time", text(), schema.Sometimes))
	after.Fields = slices.Clone(after.Fields)
	after.Fields[2].Shape.Of = &steps
	after.Fields[4].Shape.Words = after.Fields[4].Shape.Words[:1]
	want := strings.Join([]string{
		"2 changes, 2 breaking",
		"- `heat` no longer takes the word `high`: a document written before is refused after; one written after is read before",
		"- `steps.time` is added, text, optional: a document written before is read after; one written after is refused before",
		"",
	}, "\n")
	if got := schema.Report(schema.Diff(before, after)); got != want {
		t.Errorf("got:\n%s\nwant:\n%s", got, want)
	}
	if got := schema.Report(nil); got != "no change\n" {
		t.Errorf("an empty report says %q", got)
	}
}
