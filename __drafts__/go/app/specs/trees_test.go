package specs_test

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"spwn.sh/app"
	"spwn.sh/core"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/kernel/command"
	mac "spwn.sh/core/machine/machine/specs/replaced"
)

// value: the tree of each space the program builds, by the key `navigation.read` answers it under, and the golden of
// each. The Machine tree is the navigation brick's golden, `core/engine/navigation/specs/trees/machine.json`.
var trees = []string{"agent", "os"}

// value: a group of a tree, its entries kept as written and each read by the page it opens.
type group struct {
	Entries []json.RawMessage `json:"entries"`
	Title   string            `json:"title,omitempty"`
}

// value: the tree the program of this tree builds, its every extension listed, over the released Spwn's two machines:
// the answer of `navigation.read`, read in the process as the engine answers it.
func built(t *testing.T) map[string]json.RawMessage {
	t.Helper()
	home := t.TempDir()
	released := mac.Programs(t, home, map[string]string{"dev": "running", "lab": "stopped"}, nil)
	source := fake.Configuration{Variables: map[string]string{"PATH": released + ":/usr/bin:/bin", "HOME": home}}
	composed, err := core.Over(source, &fake.Clock{At: time.Unix(0, 0), Step: time.Minute}, core.World{Project: t.TempDir(), ProvedSSH: true}, app.Extensions...)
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

func opened(t *testing.T, entry json.RawMessage) string {
	t.Helper()
	var named struct {
		Page string `json:"page"`
	}
	if err := json.Unmarshal(entry, &named); err != nil || named.Page == "" {
		t.Fatalf("an entry opens no page: %s", entry)
	}
	return named.Page
}

// value: the pages the trees still owe, each the page of its line and the lot named beside it.
func owed(t *testing.T, file string) map[string]string {
	t.Helper()
	written, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	pending := map[string]string{}
	for _, line := range strings.Split(strings.TrimSpace(string(written)), "\n") {
		page, lot, found := strings.Cut(line, " ")
		if !found || page == "" || lot == "" || strings.Contains(lot, " ") {
			t.Fatalf("%s: %q is no line of a page and the lot that builds it", file, line)
		}
		if _, twice := pending[page]; twice {
			t.Fatalf("%s: %s is written twice", file, page)
		}
		pending[page] = lot
	}
	return pending
}

// value: a tree with every entry that opens a page still owed taken out, and a group left with none taken out with
// them, laid out compact.
func owing(t *testing.T, groups []group, pending map[string]string, met map[string]bool) string {
	t.Helper()
	kept := []group{}
	for _, each := range groups {
		entries := []json.RawMessage{}
		for _, entry := range each.Entries {
			page := opened(t, entry)
			if _, owes := pending[page]; owes {
				met[page] = true
				continue
			}
			entries = append(entries, entry)
		}
		if len(entries) > 0 {
			kept = append(kept, group{Entries: entries, Title: each.Title})
		}
	}
	laid, err := json.Marshal(kept)
	if err != nil {
		t.Fatal(err)
	}
	return string(laid)
}

// invariant: the golden of the Agent tree and of the OS tree is the tree the program is to build, its target, written
// by hand; it is never rewritten from what the program builds. A page of it the program does not build yet is a line
// of `trees/pending.txt` naming the lot that builds it. The program builds the golden less its pending pages, exactly;
// a pending page it builds, or one the golden does not hold, is red, so the list only shrinks.
func TestTheAgentAndOSTreesAreTheirGoldensLessWhatIsPending(t *testing.T) {
	goldens, err := filepath.Abs("trees")
	if err != nil {
		t.Fatal(err)
	}
	tree := built(t)
	pending := owed(t, filepath.Join(goldens, "pending.txt"))
	met := map[string]bool{}
	for _, space := range trees {
		written, err := os.ReadFile(filepath.Join(goldens, space+".json"))
		if err != nil {
			t.Fatal(err)
		}
		var target, made []group
		if err := json.Unmarshal(written, &target); err != nil {
			t.Fatalf("the golden of %s: %v", space, err)
		}
		if err := json.Unmarshal(tree[space], &made); err != nil {
			t.Fatalf("the tree of %s: %v", space, err)
		}
		for _, each := range made {
			for _, entry := range each.Entries {
				if page := opened(t, entry); pending[page] != "" {
					t.Errorf("the program builds %s, still pending on %s: its line goes", page, pending[page])
				}
			}
		}
		owes, builds := owing(t, target, pending, met), owing(t, made, map[string]string{}, map[string]bool{})
		if owes != builds {
			t.Errorf("the tree of %s is\n%s\nits golden, less what is pending, holds\n%s", space, builds, owes)
		}
	}
	for page, lot := range pending {
		if !met[page] {
			t.Errorf("%s is pending on %s, and no golden holds it", page, lot)
		}
	}
}
