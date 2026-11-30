package specs_test

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"os"
	"path/filepath"
	"testing"
	"time"

	"spwn.sh/app"
	"spwn.sh/core"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/kernel/command"
	mac "spwn.sh/core/machine/machine/specs/replaced"
)

var updateTrees = flag.Bool("update", false, "rewrite the goldens of the Agent and OS trees from what the program builds")

// value: the tree of each space the program builds, by the key `navigation.read` answers it under, and the golden of
// each. The Machine tree is the navigation brick's golden, `core/engine/navigation/specs/trees/machine.json`.
var trees = []string{"agent", "os"}

// value: the tree the program of this tree builds, its every extension listed, over the released Spwn's two machines:
// the answer of `navigation.read`, read in the process as the engine answers it.
func built(t *testing.T) map[string]json.RawMessage {
	t.Helper()
	released := mac.Programs(t, map[string]string{"dev": "running", "lab": "stopped"}, nil)
	source := fake.Configuration{Variables: map[string]string{"PATH": released + ":/usr/bin:/bin", "HOME": t.TempDir()}}
	composed, err := core.Over(source, &fake.Clock{At: time.Unix(0, 0), Step: time.Minute}, core.World{Project: t.TempDir()}, app.Extensions...)
	if err != nil {
		t.Fatal(err)
	}
	memory := t.TempDir()
	t.Chdir(memory)
	folder, err := os.Open(memory)
	if err != nil {
		t.Fatal(err)
	}
	defer folder.Close()
	closed, err := composed.Remember(context.Background(), int(folder.Fd()))
	if err != nil {
		t.Fatal(err)
	}
	defer closed()
	exit, answered, refused := command.Program{Name: "spwn", Calls: composed.Calls}.Told(context.Background(), []string{"navigation", "read"})
	if exit != 0 {
		t.Fatalf("navigation read: exit %d\n%s", exit, refused)
	}
	var tree map[string]json.RawMessage
	if err := json.Unmarshal([]byte(answered), &tree); err != nil {
		t.Fatal(err)
	}
	return tree
}

// invariant: the golden of the Agent tree and of the OS tree is what the program builds of it: a hand edit of either
// file, or a change of what the program lists that the file does not follow, is red. `-update` rewrites both, and the
// rewrite is the commit that says so. A file is read compact, so the formatter may lay it out as it likes; what the
// trees still owe is `trees/pending.txt`.
func TestTheAgentAndOSTreesAreTheGoldens(t *testing.T) {
	goldens, err := filepath.Abs("trees")
	if err != nil {
		t.Fatal(err)
	}
	tree := built(t)
	for _, space := range trees {
		var indented bytes.Buffer
		if err := json.Indent(&indented, tree[space], "", "    "); err != nil {
			t.Fatalf("the tree of %s: %v", space, err)
		}
		if *updateTrees {
			if err := os.WriteFile(filepath.Join(goldens, space+".json"), append(indented.Bytes(), '\n'), 0o644); err != nil {
				t.Fatal(err)
			}
			continue
		}
		golden, err := os.ReadFile(filepath.Join(goldens, space+".json"))
		if err != nil {
			t.Fatal(err)
		}
		var kept, made bytes.Buffer
		if err := json.Compact(&kept, golden); err != nil {
			t.Fatal(err)
		}
		if err := json.Compact(&made, tree[space]); err != nil {
			t.Fatal(err)
		}
		if kept.String() != made.String() {
			t.Errorf("the tree of %s is\n%s\nthe golden holds\n%s", space, made.String(), kept.String())
		}
	}
}
