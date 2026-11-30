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

// value: the three spaces, each with the tree the desktop draws for it, written as the kernel writes a navigation.
var spaces = []struct {
	name  string
	space extension.Space
}{
	{"machine", extension.MachineSpace},
	{"agent", extension.AgentSpace},
	{"os", extension.OSSpace},
}

func tree(t *testing.T, name string) ([]page.Group, string) {
	t.Helper()
	raw, err := os.ReadFile("trees/" + name + ".json")
	if err != nil {
		t.Fatal(err)
	}
	var compact bytes.Buffer
	if err := json.Compact(&compact, raw); err != nil {
		t.Fatalf("the tree of %s is no JSON: %v", name, err)
	}
	var groups []page.Group
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&groups); err != nil {
		t.Fatalf("the tree of %s is no list of groups: %v", name, err)
	}
	return groups, compact.String()
}

// invariant: the tree of each space is a golden the kernel writes back key for key, sound, and the space shows
// every extension that says it and no extension that says another: the Extensions group of a space lists the
// extensions of that space, and the Agent and OS spaces list each of theirs.
func TestEachSpaceHasItsTreeAsAGolden(t *testing.T) {
	for _, space := range spaces {
		groups, raw := tree(t, space.name)
		navigation := page.Navigation{}
		switch space.space {
		case extension.MachineSpace:
			navigation.Machine = groups
		case extension.AgentSpace:
			navigation.Agent = groups
		case extension.OSSpace:
			navigation.OS = groups
		}
		if err := navigation.Sound(); err != nil {
			t.Errorf("the tree of %s is not sound: %v", space.name, err)
		}
		written, err := json.Marshal(groups)
		if err != nil || string(written) != raw {
			t.Errorf("the tree of %s is written\n%s\nwant\n%s(%v)", space.name, written, raw, err)
		}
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
				name := strings.ToLower(entry.Label)
				listed[name] = true
				if !theirs[name] {
					t.Errorf("the tree of %s lists %s, which is no extension of that space", space.name, entry.Label)
				}
				if entry.Page != space.name+"/"+name {
					t.Errorf("the entry %s of the space %s opens %s", entry.Label, space.name, entry.Page)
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
