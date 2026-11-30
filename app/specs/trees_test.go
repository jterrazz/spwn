package specs_test

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"os"
	"strings"
	"testing"

	"spwn.sh/app"
	"spwn.sh/core/engine/navigation"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/page"
)

var update = flag.Bool("update", false, "rewrite the golden of the Machine tree from what the kernel builds")

// value: the three spaces, each with the tree the desktop draws for it.
var spaces = []struct {
	name  string
	space extension.Space
}{
	{"machine", extension.MachineSpace},
	{"agent", extension.AgentSpace},
	{"os", extension.OSSpace},
}

func tree(t *testing.T, name string) []page.Group {
	t.Helper()
	raw, err := os.ReadFile("trees/" + name + ".json")
	if err != nil {
		t.Fatal(err)
	}
	var groups []page.Group
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&groups); err != nil {
		t.Fatalf("the tree of %s is no list of groups: %v", name, err)
	}
	return groups
}

// value: what the kernel builds of the Machine tree for two machines, one of which needs its owner, indented; the
// golden is read compact, so the formatter of the repository may lay it out as it likes.
func built(t *testing.T) []byte {
	t.Helper()
	given := navigation.Given{
		Machines: func(context.Context) ([]string, error) { return []string{"dev", "lab"}, nil },
		Needs: func(_ context.Context, machine string) int {
			if machine == "lab" {
				return 2
			}
			return 0
		},
	}
	for _, handler := range navigation.Compose(given) {
		if handler.Meta().Name != "navigation.read" {
			continue
		}
		answer, err := handler.Invoke(context.Background(), nil, nil)
		if err != nil {
			t.Fatal(err)
		}
		read, ok := answer.(page.Navigation)
		if !ok {
			t.Fatalf("navigation.read answers %T", answer)
		}
		written, err := json.Marshal(read.Machine)
		if err != nil {
			t.Fatal(err)
		}
		var indented bytes.Buffer
		if err := json.Indent(&indented, written, "", "    "); err != nil {
			t.Fatal(err)
		}
		return append(indented.Bytes(), '\n')
	}
	t.Fatal("no call navigation.read")
	return nil
}

// invariant: the golden of the Machine tree is what the kernel builds of it: a hand edit of the file, or a change of
// what the kernel writes that the file does not follow, is red. `-update` rewrites it from the kernel, and the
// rewrite is the commit that says so.
func TestTheMachineTreeIsWhatTheKernelBuilds(t *testing.T) {
	want := built(t)
	if *update {
		if err := os.WriteFile("trees/machine.json", want, 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	golden, err := os.ReadFile("trees/machine.json")
	if err != nil {
		t.Fatal(err)
	}
	var kept, laid bytes.Buffer
	if err := json.Compact(&kept, golden); err != nil {
		t.Fatal(err)
	}
	if err := json.Compact(&laid, want); err != nil {
		t.Fatal(err)
	}
	if kept.String() != laid.String() {
		t.Errorf("the Machine tree the kernel builds is\n%s\nthe golden holds\n%s", laid.String(), kept.String())
	}
}

// invariant: the Extensions group of each tree lists extensions of the program that say that space, and the Agent
// and OS trees list every one of theirs; a tree names an extension by the page it opens, since a label is no name.
func TestEachTreeListsTheExtensionsOfItsSpace(t *testing.T) {
	for _, space := range spaces {
		groups := tree(t, space.name)
		theirs := map[string]bool{}
		for _, part := range app.Extensions {
			if part.Space == space.space {
				theirs[part.Name] = true
			}
		}
		listed := map[string]bool{}
		for _, group := range groups {
			if group.Title != "Extensions" {
				continue
			}
			for _, entry := range group.Entries {
				name := strings.TrimPrefix(entry.Page, space.name+"/")
				listed[name] = true
				if !theirs[name] {
					t.Errorf("the tree of %s lists %s, which opens %s and is no extension of that space", space.name, entry.Label, entry.Page)
				}
			}
		}
		if space.space == extension.MachineSpace {
			continue
		}
		for name := range theirs {
			if !listed[name] {
				t.Errorf("the tree of %s does not list %s, an extension of that space", space.name, name)
			}
		}
	}
}
