package host

import (
	"bufio"
	"context"
	"encoding/json"
	"flag"
	"os"
	"testing"
	"testing/fstest"

	"spwn.sh/core/extension"
)

var (
	portGiven = flag.String("port.given", "", "a file of entries, one JSON line each: the kind, the name, the bytes in base64")
	portOut   = flag.String("port.out", "", "the file the oracle's answers are written to, one JSON line each")
)

// value: one entry the port hands the oracle: its kind, its name, and the bytes of its file.
type portEntry struct {
	Kind  string `json:"kind"`
	Name  string `json:"name"`
	Bytes []byte `json:"base64"`
}

// value: what the oracle answered for it: the document it hands the kind, or the error that refused it.
type portAnswer struct {
	Kind     string `json:"kind"`
	Name     string `json:"name"`
	Written string `json:"written"`
	Error    string `json:"error"`
}

// invariant: each entry is read by `Entries` itself, shipped alone under `store/<kind>/<name>.yaml` by a kind that
// accepts every document, so what is compared is go-yaml's reading and the writing of its JSON, nothing a schema says.
// The file is laid over the package by `go test -overlay` and sits under `testdata`, which `go build`, `go vet` and
// `go test` leave alone: nothing of the oracle is written.
func TestPortEntries(t *testing.T) {
	if *portGiven == "" || *portOut == "" {
		t.Skip("run by the port's differential of entries alone")
	}
	in, err := os.Open(*portGiven)
	if err != nil {
		t.Fatal(err)
	}
	defer in.Close()
	out, err := os.Create(*portOut)
	if err != nil {
		t.Fatal(err)
	}
	defer out.Close()
	lines := bufio.NewScanner(in)
	lines.Buffer(make([]byte, 1<<20), 1<<24)
	for lines.Scan() {
		var one portEntry
		if err := json.Unmarshal(lines.Bytes(), &one); err != nil {
			t.Fatal(err)
		}
		kind := extension.Kind{
			Name:    one.Kind,
			Shipped: fstest.MapFS{"store/" + one.Kind + "/" + one.Name + ".yaml": {Data: one.Bytes}},
			Accepts: func(json.RawMessage) error { return nil },
		}
		said := portAnswer{Kind: one.Kind, Name: one.Name}
		entries, err := Entries(context.Background(), kind, nil)
		switch {
		case err != nil:
			said.Error = err.Error()
		case len(entries) == 1:
			said.Written = string(entries[0].Document)
		}
		line, err := json.Marshal(said)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := out.Write(append(line, '\n')); err != nil {
			t.Fatal(err)
		}
	}
	if err := lines.Err(); err != nil {
		t.Fatal(err)
	}
}
