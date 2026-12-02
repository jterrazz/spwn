package own

import (
	"bufio"
	"encoding/base64"
	"encoding/json"
	"flag"
	"fmt"
	"math/rand/v2"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/kernel/schema"
)

var (
	portOut   = flag.String("port.out", "", "the folder the judged documents are written to")
	portSeeds = flag.Int("port.seeds", 100, "how many seeds are judged")
)

// value: a place of a document as the port's differential reads it, the twin of the driver's own.
type portTree struct {
	Form   int         `json:"form"`
	Line   int         `json:"line"`
	Column int         `json:"column"`
	Text   string      `json:"text"`
	Keys   []*portTree `json:"keys"`
	Items  []*portTree `json:"items"`
}

func portGrown(n *schema.Node) *portTree {
	if n == nil {
		return nil
	}
	t := &portTree{Form: int(n.Form), Line: n.Line, Column: n.Column, Text: n.Text, Keys: []*portTree{}, Items: []*portTree{}}
	for _, key := range n.Keys {
		t.Keys = append(t.Keys, portGrown(key))
	}
	for _, item := range n.Items {
		t.Items = append(t.Items, portGrown(item))
	}
	return t
}

type portRefusal struct {
	Line    int    `json:"line"`
	Column  int    `json:"column"`
	Path    string `json:"path"`
	Rule    string `json:"rule"`
	Says    string `json:"says"`
	Nearest string `json:"nearest"`
}

type portJudged struct {
	Case     string        `json:"case"`
	Kind     string        `json:"kind"`
	Raw      string        `json:"raw"`
	Tree     *portTree     `json:"tree"`
	Refusals []portRefusal `json:"refusals"`
}

func portJSON(n *schema.Node) any {
	switch n.Form {
	case schema.Mapping:
		ordered := []string{}
		for i, key := range n.Keys {
			value, _ := json.Marshal(portJSON(n.Items[i]))
			name, _ := json.Marshal(key.Text)
			ordered = append(ordered, string(name)+":"+string(value))
		}
		return json.RawMessage("{" + strings.Join(ordered, ",") + "}")
	case schema.Sequence:
		items := []any{}
		for _, item := range n.Items {
			items = append(items, portJSON(item))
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

var portAlphabet = []string{":", "-", " ", "\n", "[", "]", "{", "}", ",", "#", "&a", "*a", "!!str ", "'", "\"", "|", ">", "\t", "?", "null", "true", "1", "\\", "é", "---"}

func portMutated(raw []byte, random *rand.Rand) []byte {
	text := string(raw)
	for range 1 + random.IntN(3) {
		at := random.IntN(len(text) + 1)
		end := min(len(text), at+random.IntN(2))
		text = text[:at] + portAlphabet[random.IntN(len(portAlphabet))] + text[end:]
	}
	return []byte(text)
}

func portJudge(made string, raw []byte) portJudged {
	root, refusals := Document.Judge("fuzz.yaml", raw)
	said := []portRefusal{}
	for _, r := range refusals {
		said = append(said, portRefusal{Line: r.Line, Column: r.Column, Path: r.Path, Rule: r.Rule, Says: r.Says, Nearest: r.Nearest})
	}
	return portJudged{Case: made, Kind: Document.Named(), Raw: base64.StdEncoding.EncodeToString(raw), Tree: portGrown(root), Refusals: said}
}

// invariant: the document this package keeps under `internal/`, which no driver outside it can import, is judged
// here by the oracle for the port's differential: printed, written as the engine writes its state, and both mutated.
// The file is laid over the package by `go test -overlay` and sits under `testdata`, which `go build`, `go vet`
// and `go test` leave alone: it is compiled over that package alone, and nothing of the oracle is written.
func TestPortDump(t *testing.T) {
	seeds := *portSeeds
	file, err := os.Create(filepath.Join(*portOut, Document.Named()+".jsonl"))
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	writer := bufio.NewWriter(file)
	defer writer.Flush()
	encoder := json.NewEncoder(writer)
	encoder.SetEscapeHTML(false)
	for s := uint64(1); s <= uint64(seeds); s++ {
		random := rand.New(rand.NewPCG(s, 0x0e1f))
		generated := schema.Generate(Document, s)
		printed := schema.Print(generated)
		written, _ := json.Marshal(portJSON(generated))
		_ = encoder.Encode(portJudge(fmt.Sprintf("seed %d printed", s), printed))
		_ = encoder.Encode(portJudge(fmt.Sprintf("seed %d written", s), written))
		_ = encoder.Encode(portJudge(fmt.Sprintf("seed %d mutated", s), portMutated(printed, random)))
		_ = encoder.Encode(portJudge(fmt.Sprintf("seed %d mutated written", s), portMutated(written, random)))
	}
}
