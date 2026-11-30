package specs_test

import (
	"bytes"
	"encoding/json"
	"os"
	"strings"
	"testing"

	"spwn.sh/app"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/page"
)

// value: the two spaces whose trees the kernel does not build yet, each with the tree it is expected to build, kept
// as a fixture of the pending case in `trees/pending.txt`.
var targets = []struct {
	name  string
	space extension.Space
}{
	{"agent", extension.AgentSpace},
	{"os", extension.OSSpace},
}

func target(t *testing.T, name string) []page.Group {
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

// invariant: the Extensions group of the tree a space is expected to have lists every extension of the program that
// says that space, and no other; a tree names an extension by the page it opens, since a label is no name.
func TestEachTargetTreeListsTheExtensionsOfItsSpace(t *testing.T) {
	for _, space := range targets {
		theirs := map[string]bool{}
		for _, part := range app.Extensions {
			if part.Space == space.space {
				theirs[part.Name] = true
			}
		}
		listed := map[string]bool{}
		for _, group := range target(t, space.name) {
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
		for name := range theirs {
			if !listed[name] {
				t.Errorf("the tree of %s does not list %s, an extension of that space", space.name, name)
			}
		}
	}
}
