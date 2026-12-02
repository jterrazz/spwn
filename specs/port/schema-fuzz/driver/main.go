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
var alphabet = []string{":", "-", " ", "  ", "\n", "[", "]", "{", "}", ",", "#", "&a", "*a", "!", "!!str ", "!!int ", "'", "\"", "|", ">", "\t", "?", "%", "@", "`", "<<", "~", "null", "true", "1", "0x1F", "1e3", ".5", "-0", "yes", "\\", "\x00", "\r", "\xef\xbb\xbf", "é", "kind", "name", "steps", "__proto__", "---", "...", "\x85", " ", "\xff",
	"0o17", "017", ".inf", ".nan", "1:20", "2001-01-01", "on", "y", "1_000", "!!binary ", "!custom ", "constructor", "True", "TRUE", "False", "Null", "NULL",
	"!!timestamp ", "!!merge ", "!!omap ", "!! ", "\\\"", " #", "\n  ", "\"\n", "\n\t", "\t\n", " \t#", "?x", ":a", "a?b", "|\n   ", ">\n   ", "|2\n", "|+\n", "\xe2\x80\xa8", "\xef\xbb\xbf\n"}

// value: the plain scalars go-yaml's resolver decides: every word of its table, in each case it knows and in the
// cases it does not, the numbers at the bounds of 64 bits, each base, each float, underscores where they are read and
// where they are not, and the tags that set a type aside.
var words = []string{
	"", "~", "null", "Null", "NULL", "nULL", "true", "True", "TRUE", "tRUE", "false", "False", "FALSE", "yes", "Yes", "YES", "no", "No", "NO", "on", "On", "ON", "off",
	"Off", "OFF", "y", "Y", "n", "N", "t", "f", "<<", ".nan", ".NaN", ".NAN", ".nAn", ".inf", ".Inf", ".INF", "+.inf", "+.Inf", "+.INF", "-.inf", "-.Inf", "-.INF", "-.iNF",
	"0", "-0", "+0", "1", "-1", "+1", "007", "017", "08", "0o17", "0O17", "-0o17", "0o8", "0x1F", "0X1F", "-0x1F", "0xG", "0b101", "0B101", "-0b101", "0b2", "+0b1", "+0o7", "0b-1", "0b+0", "0b-0", "0o-7", "0o+7", "-0b-1", "-0o+7", "0b--1",
	"9223372036854775807", "9223372036854775808", "-9223372036854775808", "-9223372036854775809", "18446744073709551615", "18446744073709551616",
	"0x7FFFFFFFFFFFFFFF", "0x8000000000000000", "0xFFFFFFFFFFFFFFFF", "0x10000000000000000", "-0x8000000000000000", "-0x8000000000000001",
	"0b1111111111111111111111111111111111111111111111111111111111111111", "0b11111111111111111111111111111111111111111111111111111111111111111",
	"-0b1000000000000000000000000000000000000000000000000000000000000000", "-0b1000000000000000000000000000000000000000000000000000000000000001",
	"0o1777777777777777777777", "0o2000000000000000000000", "-0o1000000000000000000000", "-0o1000000000000000000001", "01777777777777777777777", "02000000000000000000000",
	"1.5", "-1.5", "+1.5", "1.", "5.", ".5", "-.5", "+.5", "1e3", "1E3", "1e+3", "1e-3", "1.5e3", "1.5e+3", ".5e3", "1e", "e3", "1e400", "-1e400", "1e-400", "1.5.5", "1..5",
	"0x1p3", "0x.8p1", "1_000", "1__000", "_1", "1_", "1_000.5", "1_0e1_0", "0x_1F", "0x1_F", "0_17", "0o_17", "0b_1", ".5_", "._5", ".5_1", ".5_e1", "1._5", "-_1",
	"1:20", "1:20:30", "190:20:30", "1:20.5", "2001-01-01", "2001-1-1", "2001-01-01T00:00:00Z", "2001-01-01 00:00:00", "2001-01-01t00:00:00.5+01:00", "2001-13-45",
	"Infinity", "inf", "NaN", "nan", "+", "-", ".", "..", "+.", "-.", "0x", "0o", "0b", "- 1", "1 2", "0 x1", "constructor", "__proto__", "toString",
	"!!str 1", "!!int 1", "!!int x", "!!float 1", "!!float x", "!!bool true", "!!bool maybe", "!!null x", "!!null ~", "!!binary aGk=", "!!binary !", "!!timestamp nope",
	"!!timestamp 2001-01-01", "!!merge x", "!!omap x", "!!set x", "!!seq x", "!!map x", "!custom x", "! 1", "! true", "!<tag:yaml.org,2002:int> 1", "!<x> 1", "!e%21 1", "!!",
	"!", "!x,y", "\"1\"", "'1'", "\"true\"", "'~'", "\"\"", "''", "\"<<\"", "'<<'", "\"\\x31\"", "\"a\\\"", "\"\\'\"", "\"a\nb\"", "\"a\n\n b\"", "'a\n b'", "\"a\\\n  b\"",
	"|\n  1", "|\n  water", ">\n  water", "|2\n   water", "|+\n  water", "|-\n  water\n", ">-\n  a\n  b\n\n  c\n", "|\n", "|0\n a", "|\t\n a", "a # b", "a#b", "a: b", "a:b", "[1]",
	"{a: 1}", "[]", "{}", "&a 1", "*a", "&a", "? 1", "- 1", "@", "`", "%", "#", "a\tb", "\t1", "1\t", "é", "\xef\xbb\xbf1", "1\xe2\x80\xa82", "1\xc2\x852",
}

var letters = []string{
	"0", "1", "7", "8", "9", "+", "-", ".", "_", "e", "E", "x", "X", "o", "O", "b", "B", "a", "f", "F", ":", "~", "n", "N", "u", "l", "L", "t", "T", "r", "y", "Y", "i", "I", "s",
	" ", "inf", "nan", "NaN", "null", "true", "false", "0x", "0o", "0b", "!!int ", "!!float ", "!!str ", "!!bool ", "!!null ", "!!binary ", "!x ", "'", "\"", "<<",
}

var frames = []string{"x: %s\n", "- %s\n", "[%s]\n", "{x: %s}\n", "x: %s", "%s: 1\n", "x:\n  - %s\n  - y\n"}

// value: one scalar of a seed: a word of the list, or a few letters of the alphabet a number is written with.
func scalar(random *rand.Rand) string {
	if random.IntN(3) == 0 {
		return words[random.IntN(len(words))]
	}
	written := ""
	for range 1 + random.IntN(7) {
		written += letters[random.IntN(len(letters))]
	}
	return written
}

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

// invariant: every word is judged once as the value of a key, then each seed gives one scalar in one frame: the
// value of a key, an item of a list, an item or a value inside brackets, a text with no line break after it, a key.
func scalars(encoder *json.Encoder, seed uint64, count int) {
	for i, word := range words {
		one := judge(recipes, fmt.Sprintf("word %d", i), []byte("x: "+word+"\n"))
		one.Kind = "scalar"
		_ = encoder.Encode(one)
	}
	for s := seed; s < seed+uint64(count); s++ {
		random := rand.New(rand.NewPCG(s, 0x5ca1a7))
		raw := fmt.Sprintf(frames[random.IntN(len(frames))], scalar(random))
		one := judge(recipes, fmt.Sprintf("scalar %d", s), []byte(raw))
		one.Kind = "scalar"
		_ = encoder.Encode(one)
	}
}

// invariant: a line of the given file is one JSON string, or one object {"base64": "..."} for the bytes no JSON
// string holds: a lone surrogate, a byte that is no UTF-8, a UTF-16 document.
func givenBytes(line string) ([]byte, bool) {
	var text string
	if json.Unmarshal([]byte(line), &text) == nil {
		return []byte(text), true
	}
	var held struct {
		Base64 string `json:"base64"`
	}
	if json.Unmarshal([]byte(line), &held) != nil {
		return nil, false
	}
	decoded, err := base64.StdEncoding.DecodeString(held.Base64)
	return decoded, err == nil
}

func main() {
	seed := flag.Uint64("seed", 1, "the first seed")
	count := flag.Int("n", 100, "how many seeds")
	out := flag.String("out", "", "where the documents are written, one JSON line each")
	given := flag.String("given", "", "a file of documents, one JSON string or one {\"base64\": \"...\"} a line, judged as recipes alone")
	describing := flag.String("describe", "", "where the describer's answer for the specimen documents is written")
	scalared := flag.Bool("scalars", false, "judge the words of the resolver and one generated scalar a seed, in place of documents")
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
			raw, ok := givenBytes(line)
			if !ok {
				continue
			}
			_ = encoder.Encode(judge(recipes, fmt.Sprintf("given %d", i+1), raw))
		}
		return
	}
	if *scalared {
		scalars(encoder, *seed, *count)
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
