package main

import (
	"bufio"
	"encoding/base64"
	"encoding/json"
	"flag"
	"fmt"
	"math/rand/v2"
	"os"
	"strings"

	devicecontract "spwn.sh/core/engine/device/contract"
	enginecontract "spwn.sh/core/engine/engine/contract"
	findingscontract "spwn.sh/core/engine/findings/contract"
	vaultcontract "spwn.sh/core/engine/vault/contract"
	"spwn.sh/core/kernel/schema"
	pluginscontract "spwn.sh/core/machine/plugin/contract"
	setupcontract "spwn.sh/core/machine/setup/contract"
	"spwn.sh/core/plugin"
	journalcontract "spwn.sh/primitives/journal/contract"
)

// value: the specimen of the schema's own tests, described here again since a test file is no package.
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

// value: every document the oracle keeps as a file and can reach from outside its bricks: what its engine writes as
// state, and the manifest a person writes. The image store's and the machine's records sit under `internal/`.
var documents = []schema.Described{
	recipes,
	devicecontract.BookOf,
	enginecontract.History("A history."),
	enginecontract.SourceDocument,
	enginecontract.SwitchDocument,
	findingscontract.ClearanceDocument,
	findingscontract.TriedDocument,
	vaultcontract.BookOf,
	pluginscontract.InstallDocument,
	setupcontract.NamedDocument,
	plugin.Document,
	journalcontract.Document,
}

type tree struct {
	Form   int     `json:"form"`
	Line   int     `json:"line"`
	Column int     `json:"column"`
	Text   string  `json:"text"`
	Keys   []*tree `json:"keys"`
	Items  []*tree `json:"items"`
}

func grown(n *schema.Node) *tree {
	if n == nil {
		return nil
	}
	t := &tree{Form: int(n.Form), Line: n.Line, Column: n.Column, Text: n.Text, Keys: []*tree{}, Items: []*tree{}}
	for _, key := range n.Keys {
		t.Keys = append(t.Keys, grown(key))
	}
	for _, item := range n.Items {
		t.Items = append(t.Items, grown(item))
	}
	return t
}

type refusal struct {
	Line    int    `json:"line"`
	Column  int    `json:"column"`
	Path    string `json:"path"`
	Rule    string `json:"rule"`
	Says    string `json:"says"`
	Nearest string `json:"nearest"`
}

// value: one document read by the oracle: what it was made from, its bytes, the document it was judged as, the tree
// and every refusal.
type judged struct {
	Case     string    `json:"case"`
	Kind     string    `json:"kind"`
	Raw      string    `json:"raw"`
	Tree     *tree     `json:"tree"`
	Refusals []refusal `json:"refusals"`
}

// value: the characters a slip of the hand or a hostile writer puts in a document, YAML's own indicators first.
var alphabet = []string{":", "-", " ", "  ", "\n", "[", "]", "{", "}", ",", "#", "&a", "*a", "!", "!!str ", "!!int ", "'", "\"", "|", ">", "\t", "?", "%", "@", "`", "<<", "~", "null", "true", "1", "0x1F", "1e3", ".5", "-0", "yes", "\\", "\x00", "\r", "\xef\xbb\xbf", "é", "kind", "name", "steps", "__proto__", "---", "...", "\x85", " ", "\xff"}

func mutated(raw []byte, random *rand.Rand) []byte {
	text := string(raw)
	for range random.IntN(4) {
		at := 0
		if len(text) > 0 {
			at = random.IntN(len(text) + 1)
		}
		piece := alphabet[random.IntN(len(alphabet))]
		switch random.IntN(3) {
		case 0:
			text = text[:at] + piece + text[at:]
		case 1:
			end := min(len(text), at+1+random.IntN(3))
			text = text[:at] + text[end:]
		default:
			end := min(len(text), at+1)
			text = text[:at] + piece + text[end:]
		}
	}
	return []byte(text)
}

// value: a generated tree as the engine writes its state, one line of JSON: a map an object, a list an array, a yes
// or no a boolean, a number a number, a text a string.
func asJSON(n *schema.Node) any {
	switch n.Form {
	case schema.Mapping:
		ordered := []string{}
		for i, key := range n.Keys {
			value, _ := json.Marshal(asJSON(n.Items[i]))
			name, _ := json.Marshal(key.Text)
			ordered = append(ordered, string(name)+":"+string(value))
		}
		return json.RawMessage("{" + strings.Join(ordered, ",") + "}")
	case schema.Sequence:
		items := []any{}
		for _, item := range n.Items {
			items = append(items, asJSON(item))
		}
		return items
	case schema.YesNo:
		return n.Text == "true"
	case schema.Number:
		return json.RawMessage(n.Text)
	case schema.Nothing:
		return nil
	}
	return n.Text
}

func judge(d schema.Described, made string, raw []byte) judged {
	root, refusals := d.Judge("fuzz.yaml", raw)
	said := []refusal{}
	for _, r := range refusals {
		said = append(said, refusal{Line: r.Line, Column: r.Column, Path: r.Path, Rule: r.Rule, Says: r.Says, Nearest: r.Nearest})
	}
	return judged{Case: made, Kind: d.Named(), Raw: base64.StdEncoding.EncodeToString(raw), Tree: grown(root), Refusals: said}
}

func main() {
	seed := flag.Uint64("seed", 1, "the first seed")
	count := flag.Int("n", 100, "how many seeds")
	out := flag.String("out", "", "where the documents are written, one JSON line each")
	given := flag.String("given", "", "a file of documents, one JSON string a line, judged as recipes alone")
	describing := flag.String("describe", "", "where the describer's answer for the specimen documents is written")
	flag.Parse()
	if *describing != "" {
		if err := described(*describing); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	file, err := os.Create(*out)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer file.Close()
	writer := bufio.NewWriter(file)
	defer writer.Flush()
	encoder := json.NewEncoder(writer)
	encoder.SetEscapeHTML(false)
	if *given != "" {
		lines, err := os.ReadFile(*given)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		for i, line := range strings.Split(strings.TrimSpace(string(lines)), "\n") {
			var raw string
			if json.Unmarshal([]byte(line), &raw) != nil {
				continue
			}
			_ = encoder.Encode(judge(recipes, fmt.Sprintf("given %d", i+1), []byte(raw)))
		}
		return
	}
	for s := *seed; s < *seed+uint64(*count); s++ {
		random := rand.New(rand.NewPCG(s, 0xf022))
		d := documents[int(s)%len(documents)]
		generated := schema.Generate(d, s)
		printed := schema.Print(generated)
		written, _ := json.Marshal(asJSON(generated))
		_ = encoder.Encode(judge(d, fmt.Sprintf("seed %d printed", s), printed))
		_ = encoder.Encode(judge(d, fmt.Sprintf("seed %d written", s), written))
		_ = encoder.Encode(judge(recipes, fmt.Sprintf("seed %d mutated", s), mutated(schema.Print(schema.Generate(recipes, s)), random)))
		_ = encoder.Encode(judge(recipes, fmt.Sprintf("seed %d mutated written", s), mutated(written, random)))
	}
}
