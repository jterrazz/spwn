package schema_test

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/kernel/schema"
)

type recipe struct {
	Name   string
	Serves bool
	Steps  []step
	Tags   []string
	Heat   string
	Note   *note
}

type step struct {
	Boil string
	Fry  string
}

type note struct {
	Says string
}

var (
	cooked = schema.Object("a step", "One thing done.", func(s *step, f *schema.Fields) {
		way := schema.ExactlyOne(f, "way", "is cooked one way, by `boil` or by `fry`")
		schema.Arm(f, way, "boil", &s.Boil, schema.String(), "What is boiled.", schema.Effect)
		schema.Arm(f, way, "fry", &s.Fry, schema.String(), "What is fried.", schema.Effect)
	})
	noted = schema.Object("a note", "A word of the cook.", func(n *note, f *schema.Fields) {
		schema.Required(f, "says", &n.Says, schema.String(schema.NonEmpty()), "The word.", schema.Label)
	})
	recipes = schema.Document[recipe]{Kind: "recipe", Address: "docs/recipes.md", Root: schema.Object("a recipe", "What is cooked, step by step.",
		func(r *recipe, f *schema.Fields) {
			schema.Required(f, "name", &r.Name, schema.String(schema.Pattern(`^[a-z]+$`, "lowercase letters")), "Its name.", schema.Label)
			schema.Defaulted(f, "serves", &r.Serves, schema.Bool(), true, "Whether it is served.", schema.Label)
			schema.Required(f, "steps", &r.Steps, schema.List(cooked, schema.AtLeast(1)), "What is done, in order.", schema.Effect)
			schema.Optional(f, "tags", &r.Tags, schema.List(schema.String(schema.NonEmpty()), schema.Unique()), "The words it is found by.", schema.Label)
			schema.Optional(f, "heat", &r.Heat, schema.Enum(schema.Word[string]{Value: "low", Says: "a slow fire"}, schema.Word[string]{Value: "high", Says: "a quick fire"}), "The fire.", schema.Effect)
			schema.Optional(f, "note", &r.Note, schema.Maybe(noted), "A word of the cook.", schema.Label)
		},
		schema.Rule("hot-says-why", "heat", func(r recipe) string {
			if r.Heat == "high" && len(r.Tags) == 0 {
				return "it is hot and has no tag: a hot recipe says why"
			}
			return ""
		}),
	), Retired: []schema.Hint{schema.Retired("title", "it is `name` now"), schema.Retired("steps.roast", "it is `fry` now")}}
)

// invariant: one reading answers every refusal of a file, in the order of the file, each with its line, its column
// and its sentence, and the nearest name where a slip of the hand is likely.
func TestEveryRefusalOfAFileIsAnsweredAtOnce(t *testing.T) {
	given := strings.Join([]string{
		"kind: recipe",
		"title: Soup",
		"nam: soup",
		"serves: 3",
		"steps:",
		"    - boil: water",
		"      fry: onions",
		"    - {}",
		"tags: [hot, hot, '']",
		"heat: hi",
		"note: later",
		"",
	}, "\n")
	want := []string{
		"1:1: it has no `name`",
		"2:1: `title` is no key of a recipe now: it is `name` now",
		"3:1: `nam` is no key of a recipe; the nearest is `name`",
		"4:9: `serves` is a number, where `true` or `false` is expected",
		"7:7: `steps[0]` is cooked one way, by `boil` or by `fry`, and it has `boil` and `fry`",
		"8:7: `steps[1]` is cooked one way, by `boil` or by `fry`, and it has none",
		"9:13: `tags` holds `hot` twice",
		"9:18: `tags[2]` is empty",
		"10:7: `heat` is `hi`, and it is one of `low`, `high`; the nearest is `high`",
		"11:7: `note` is text, where a map of keys is expected",
	}
	_, _, refusals := recipes.Parse("soup.yaml", []byte(given))
	if got := refusals.Sentences(); !slices.Equal(got, want) {
		t.Errorf("got:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
	whole := refusals.Error()
	if !strings.HasPrefix(whole, "soup.yaml:1:1: it has no `name`\n") || !strings.HasSuffix(whole, "\nevery key it reads: docs/recipes.md") {
		t.Errorf("as one error: %q", whole)
	}
	if refusals[2].Nearest != "name" || refusals[4].Path != "steps[0]" || refusals[4].Property() != "steps" || refusals[4].Rule != "two.way" {
		t.Errorf("the third and the fifth refusal: %+v, %+v", refusals[2], refusals[4])
	}
}

// invariant: each refusal a reading can make, alone, in its exact words.
func TestEachRefusalInItsWords(t *testing.T) {
	for _, c := range []struct {
		does  string
		given string
		says  []string
	}{
		{"a whole recipe", "kind: recipe\nname: soup\nsteps:\n    - boil: water\n", nil},
		{"no kind", "name: soup\nsteps:\n    - boil: water\n", []string{"1:1: it has no `kind`: a recipe opens with `kind: recipe`"}},
		{"another kind", "kind: menu\nname: soup\nsteps:\n    - boil: water\n", []string{"1:1: its kind is not `recipe`"}},
		{"a name that does not fit", "kind: recipe\nname: Soup\nsteps:\n    - boil: water\n", []string{"2:7: `name` is not lowercase letters"}},
		{"no step", "kind: recipe\nname: soup\nsteps: []\n", []string{"3:8: `steps` holds 0, and it holds at least 1"}},
		{"a word outside the list, with none near", "kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: volcanic\n", []string{"5:7: `heat` is `volcanic`, and it is one of `low`, `high`"}},
		{"a key below the root that is none", "kind: recipe\nname: soup\nsteps:\n    - boil: water\nnote:\n    says: slowly\n    sais: slowly\n", []string{"7:5: `note.sais` is no key of a note; the nearest is `says`"}},
		{"a rule across keys, at the key it names", "kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: high\n", []string{"5:1: it is hot and has no tag: a hot recipe says why"}},
		{"a list where keys are expected", "- kind: recipe\n", []string{"1:1: it is a list, where a map of keys is expected"}},
		{"an empty file", "", []string{"1:1: it is empty"}},
		{"what is not YAML", "kind: recipe\nname: [soup\n", []string{"1:1: it is not YAML: did not find expected ',' or ']'"}},
		{"a key written twice", "kind: recipe\nname: soup\nname: stew\nsteps:\n    - boil: water\n", []string{"3:1: `name` is written twice, the first time at line 2"}},
		{"an anchor and its alias", "kind: recipe\nname: &n soup\nsteps:\n    - boil: *n\n", []string{"2:7: an anchor (`&n`) is not read: write the value where it is used", "4:13: an alias (`*n`) is not read: write the value where it is used", "4:13: `steps[0].boil` is nothing, where text is expected"}},
		{"a second document", "kind: recipe\nname: soup\nsteps:\n    - boil: water\n---\nkind: recipe\n", []string{"5:1: it holds a second document: a file is one document"}},
	} {
		_, _, refusals := recipes.Parse("soup.yaml", []byte(c.given))
		if got := refusals.Sentences(); !slices.Equal(got, c.says) {
			t.Errorf("%s:\n got %q\nwant %q", c.does, got, c.says)
		}
	}
}

// invariant: what is read is the struct, key by key: an absent optional key is the zero value, an absent defaulted
// key its default, an absent `Maybe` nil.
func TestADocumentIsReadIntoItsStruct(t *testing.T) {
	read, root, refusals := recipes.Parse("soup.yaml", []byte("kind: recipe\nname: soup\nsteps:\n    - boil: water\n    - fry: onions\nheat: low\nnote:\n    says: slowly\n"))
	if len(refusals) > 0 {
		t.Fatal(refusals)
	}
	if read.Name != "soup" || !read.Serves || len(read.Steps) != 2 || read.Steps[1].Fry != "onions" || read.Heat != "low" || read.Tags != nil || read.Note == nil || read.Note.Says != "slowly" {
		t.Errorf("read %+v", read)
	}
	if fried := root.At("steps.fry"); len(fried) != 1 || fried[0].Text != "onions" || fried[0].Line != 5 {
		t.Errorf("the tree at steps.fry: %+v", fried)
	}
}

// invariant: a retired key is the words of a refusal alone: whatever a document holds under it is never read, and a
// description that binds one, leaves a field unbound, or gives a field two keys, panics before any document is read.
func TestARetiredKeyIsWordsAndABindingIsWhole(t *testing.T) {
	for _, held := range []string{"Soup", "[a, list]", "{deep: {deeper: 1}}", "true"} {
		_, _, refusals := recipes.Parse("soup.yaml", []byte("kind: recipe\ntitle: "+held+"\nname: soup\nsteps:\n    - boil: water\n"))
		if got := refusals.Sentences(); !slices.Equal(got, []string{"2:1: `title` is no key of a recipe now: it is `name` now"}) {
			t.Errorf("under a retired key, %s: %q", held, got)
		}
	}
	panics := func(does, want string, describe func()) {
		defer func() {
			if said, _ := recover().(string); said != want {
				t.Errorf("%s: panicked with %q, want %q", does, said, want)
			}
		}()
		describe()
	}
	if _, _, refusals := recipes.Parse("soup.yaml", []byte("kind: recipe\nname: soup\nsteps:\n    - fry: onions\n      roast: [any, thing]\n")); !slices.Equal(refusals.Sentences(), []string{"5:7: `steps[0].roast` is no key of a step now: it is `fry` now"}) || refusals[0].Rule != "retired.steps.roast" {
		t.Errorf("a retired key below the root: %+v", refusals)
	}
	panics("a retired key that is bound", "schema: note: the key `says` is retired and bound: a retired key is the words of a refusal alone", func() {
		schema.Document[note]{Kind: "note", Root: noted, Retired: []schema.Hint{schema.Retired("says", "it is gone")}}.Properties()
	})
	panics("a field no key binds", "schema: a step: the field Fry is bound by no key", func() {
		schema.Object("a step", "A step.", func(s *step, f *schema.Fields) {
			schema.Required(f, "boil", &s.Boil, schema.String(), "What is boiled.", schema.Effect)
		})
	})
	panics("a field two keys bind", "schema: a note: the keys `says` and `tells` bind one field: a key has no second name", func() {
		schema.Object("a note", "A note.", func(n *note, f *schema.Fields) {
			schema.Required(f, "says", &n.Says, schema.String(), "The word.", schema.Label)
			schema.Optional(f, "tells", &n.Says, schema.String(), "The word.", schema.Label)
		})
	})
}

// value: a fake kitchen: it lights the fire a recipe asks for, and answers what it saw.
func lit(want string) func([]byte) error {
	return func(document []byte) error {
		read, _, refusals := recipes.Parse("soup.yaml", document)
		switch {
		case len(refusals) > 0:
			return refusals
		case read.Heat != want:
			return errors.New("the fire is `" + read.Heat + "`, where `" + want + "` was asked")
		}
		return nil
	}
}

// value: a fake kitchen that lights any fire, and sees only that one is lit.
func anyFire(document []byte) error {
	if read, _, _ := recipes.Parse("soup.yaml", document); read.Heat == "" {
		return errors.New("no fire is lit")
	}
	return nil
}

// value: a fake table that serves only a recipe that says it is served.
func served(document []byte) error {
	if read, _, _ := recipes.Parse("soup.yaml", document); !read.Serves {
		return errors.New("nothing is served")
	}
	return nil
}

func property(path string) schema.Property {
	listed := recipes.Properties()
	return listed[slices.IndexFunc(listed, func(p schema.Property) bool { return p.Path == path })]
}

// invariant: a run on a system proves an effect only when it bites: green on its document, red once the property is
// taken out, red again once each word or yes-or-no written there is swapped; a run that stays green under either
// mutation proves nothing.
func TestAnEffectProofBites(t *testing.T) {
	hot := "kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: high\ntags: [winter]\n"
	for _, c := range []struct {
		does     string
		path     string
		document string
		run      func([]byte) error
		says     []string
	}{
		{"a fire that is lit as asked", "heat", hot, lit("high"), nil},
		{"a run that sees nothing", "heat", hot, func([]byte) error { return nil }, []string{
			"its run stays green without `heat`: claimed, not exercised",
			"its run stays green with each value at `heat` swapped for the next word of `low`, `high`: claimed, not exercised",
		}},
		{"a run that sees a fire, never which", "heat", hot, anyFire, []string{
			"its run stays green with each value at `heat` swapped for the next word of `low`, `high`: claimed, not exercised",
		}},
		{"a default the run cannot tell from its absence", "serves", "kind: recipe\nname: soup\nsteps:\n    - boil: water\nserves: true\n", served, []string{
			"its run stays green without `serves`: claimed, not exercised",
		}},
		{"a run red on its own document", "heat", hot, lit("low"), []string{"its run is red on its own document: the fire is `high`, where `low` was asked"}},
		{"a property its document does not write", "note.says", hot, lit("high"), []string{"its document does not write `note.says`"}},
		{"a property below a list, taken out of every item", "steps.fry", "kind: recipe\nname: soup\nsteps:\n    - fry: onions\n    - fry: leeks\nheat: low\n", lit("low"), nil},
	} {
		if got := schema.Bites(property(c.path), []byte(c.document), c.run); !slices.Equal(got, c.says) {
			t.Errorf("%s:\n got %q\nwant %q", c.does, got, c.says)
		}
	}
}

// invariant: the properties are the description, flattened: one row a path, with every proof its shape owes, and a
// claim is a proof only when the document exercises it.
func TestThePropertiesAndWhatEachOwes(t *testing.T) {
	owes := map[string][]string{}
	listed := recipes.Properties()
	for _, p := range listed {
		owes[p.Path] = p.Owes
	}
	for path, want := range map[string][]string{
		"":           {"no-kind", "other-kind", "unknown-key", "rule.hot-says-why", "retired.title", "retired.steps.roast"},
		"name":       {"accepted", "wrong-type", "missing", "does-not-fit"},
		"serves":     {"accepted", "wrong-type", "default"},
		"steps":      {"accepted", "wrong-type", "missing", "one", "too-few", "unknown-key", "none.way", "two.way", "effect"},
		"steps.boil": {"accepted", "wrong-type", "absent", "effect"},
		"tags":       {"accepted", "wrong-type", "absent", "one", "empty", "twice", "empty-text"},
		"heat":       {"accepted", "wrong-type", "absent", "word.low", "word.high", "no-word", "effect"},
		"note.says":  {"accepted", "wrong-type", "missing", "empty-text"},
	} {
		if !slices.Equal(owes[path], want) {
			t.Errorf("%q owes %q, want %q", path, owes[path], want)
		}
	}
	if len(listed) != 10 {
		t.Errorf("%d properties, want 10", len(listed))
	}
	property := func(path string) schema.Property {
		return listed[slices.IndexFunc(listed, func(p schema.Property) bool { return p.Path == path })]
	}
	for _, c := range []struct {
		path, obligation, given, refused string
	}{
		{"heat", "word.low", "kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: low\n", ""},
		{"heat", "word.high", "kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: low\n", "`word.high` is proved by a document that writes `high` at `heat`"},
		{"heat", "absent", "kind: recipe\nname: soup\nsteps:\n    - boil: water\n", ""},
		{"heat", "no-word", "kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: hi\n", ""},
		{"heat", "no-word", "kind: recipe\nname: Soup\nsteps:\n    - boil: water\n", "`no-word` is proved by a document refused under that rule at `heat`, and this one is not"},
		{"steps", "two.way", "kind: recipe\nname: soup\nsteps:\n    - {boil: water, fry: onions}\n", ""},
		{"steps", "one", "kind: recipe\nname: soup\nsteps:\n    - boil: water\n", ""},
		{"steps", "accepted", "kind: recipe\nname: Soup\nsteps:\n    - boil: water\n", "`accepted` is proved by a document that is read whole, and this one is refused: `name` is not lowercase letters"},
		{"steps", "effect", "kind: recipe\nname: soup\nsteps:\n    - boil: water\n", "`effect` is proved on a system, never by a document alone"},
		{"name", "twice", "kind: recipe\nname: soup\nsteps:\n    - boil: water\n", "`name` owes no `twice`"},
	} {
		root, refusals := recipes.Judge("soup.yaml", []byte(c.given))
		said := ""
		if err := schema.Exercises(property(c.path), c.obligation, root, refusals); err != nil {
			said = err.Error()
		}
		if said != c.refused {
			t.Errorf("%s %s: got %q, want %q", c.path, c.obligation, said, c.refused)
		}
	}
}
