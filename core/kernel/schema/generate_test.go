package schema_test

import (
	"strings"
	"testing"

	"spwn.sh/core/kernel/schema"
)

// invariant: what comes free from a description holds for the specimen: every generated document is read, its print
// comes back the same, each mutation is refused where it was made, and every obligation a document can prove is
// reached.
func TestWhatComesFreeFromADescriptionHolds(t *testing.T) {
	for _, fault := range schema.Generated(recipes, 64) {
		t.Error(fault)
	}
}

// invariant: the generated proof bites: a description whose reading forgets a refusal it owes is caught, by the
// mutation that obligation makes.
func TestAReadingThatForgetsARefusalIsCaught(t *testing.T) {
	lax := recipes
	lax.Root = schema.Object("a recipe", "What is cooked.", func(r *recipe, f *schema.Fields) {
		schema.Required(f, "name", &r.Name, schema.String(), "Its name.", schema.Label)
		schema.Defaulted(f, "serves", &r.Serves, schema.Bool(), true, "Whether it is served.", schema.Label)
		schema.Required(f, "steps", &r.Steps, schema.List(cooked, schema.AtLeast(1)), "What is done.", schema.Effect)
		schema.Optional(f, "tags", &r.Tags, schema.List(schema.String(schema.NonEmpty()), schema.Unique()), "The words.", schema.Label)
		schema.Optional(f, "heat", &r.Heat, schema.Enum(schema.Word[string]{Value: "low"}, schema.Word[string]{Value: "high"}), "The fire.", schema.Effect)
		schema.Optional(f, "note", &r.Note, schema.Maybe(noted), "A word.", schema.Label)
	})
	lying := schema.Document[recipe]{Kind: "recipe", Root: lax.Root}
	faults := schema.Generated(described{lying, recipes}, 16)
	if !strings.Contains(strings.Join(faults, "\n"), "`name` owes `does-not-fit`, and its mutation is not refused so") {
		t.Errorf("a reading with no pattern is described with one, and no mutation sees it: %q", faults)
	}
}

// value: a document that reads with one description and says it has another: what a derivation that lies looks like.
type described struct {
	reads  schema.Document[recipe]
	claims schema.Document[recipe]
}

func (d described) Named() string                 { return d.claims.Named() }
func (d described) Page() string                  { return d.claims.Page() }
func (d described) Describe() schema.Shape        { return d.claims.Describe() }
func (d described) Properties() []schema.Property { return d.claims.Properties() }
func (d described) Gone() []schema.Hint           { return nil }
func (d described) Judge(file string, raw []byte) (*schema.Node, schema.Refusals) {
	return d.reads.Judge(file, raw)
}

// invariant: a printed tree reads back as the same tree, whatever its texts hold: quotes, a colon, a word YAML would
// read as a yes or no, a number written as text, an empty text.
func TestAPrintReadsBackAsTheSameTree(t *testing.T) {
	given := "kind: recipe\nname: \"a: b\"\nserves: true\nsteps:\n    - boil: \"yes\"\n    - fry: \"\\\"quoted\\\"\"\ntags: [\"1\", \"\", \"no\"]\nnote: {says: \"é\"}\nextra: []\nmore: {}\n"
	root, _ := recipes.Judge("soup.yaml", []byte(given))
	printed := schema.Print(root)
	again, _ := recipes.Judge("soup.yaml", printed)
	if string(schema.Print(again)) != string(printed) {
		t.Errorf("the print reads back otherwise:\n%s\n%s", printed, schema.Print(again))
	}
	want := "kind: \"recipe\"\nname: \"a: b\"\nserves: true\nsteps:\n    - boil: \"yes\"\n    - fry: \"\\\"quoted\\\"\"\ntags:\n    - \"1\"\n    - \"\"\n    - \"no\"\nnote:\n    says: \"é\"\nextra: []\nmore: {}\n"
	if string(printed) != want {
		t.Errorf("got:\n%s\nwant:\n%s", printed, want)
	}
}

// invariant: no bytes make the reading panic, and every refusal it answers has a place and a sentence; a document it
// reads whole prints a document it reads whole again.
func FuzzTheReadingNeverPanics(f *testing.F) {
	for seed := range 8 {
		f.Add(schema.Print(schema.Generate(recipes, uint64(seed))))
	}
	for _, odd := range []string{"", "kind: recipe\n", "- a\n- b\n", "kind: [", "a: &x 1\nb: *x\n", "kind: recipe\n---\nkind: recipe\n", "\t\x00", "{kind: recipe, steps: [{boil: 1, fry: 2}]}", "[]0"} {
		f.Add([]byte(odd))
	}
	f.Fuzz(func(t *testing.T, raw []byte) {
		root, refusals := recipes.Judge("fuzz.yaml", raw)
		for _, r := range refusals {
			if r.Line < 1 || r.Column < 1 || r.Says == "" || r.Rule == "" {
				t.Fatalf("a refusal with no place or no sentence: %+v", r)
			}
		}
		if len(refusals) > 0 || root == nil {
			return
		}
		printed := schema.Print(root)
		if again, refused := recipes.Judge("fuzz.yaml", printed); len(refused) > 0 || string(schema.Print(again)) != string(printed) {
			t.Fatalf("a document read whole prints one that is not: %v\n%s", refused, printed)
		}
	})
}
