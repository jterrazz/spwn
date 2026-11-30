package git

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/primitives/library/contract"
)

type asked struct{ runs []string }

func (a *asked) Clone(_ context.Context, _, into string) error {
	a.runs = append(a.runs, "clone "+into)
	return os.MkdirAll(into, 0o755)
}

func (a *asked) Fetch(_ context.Context, _, copy string) (string, error) {
	a.runs = append(a.runs, "fetch "+copy)
	return "c1", nil
}

func (a *asked) Checkout(_ context.Context, copy, _ string) error {
	a.runs = append(a.runs, "checkout "+copy)
	return nil
}

func (a *asked) Head(_ context.Context, copy string) (string, error) {
	a.runs = append(a.runs, "head "+copy)
	return "c1", nil
}

func (a *asked) Changed(_ context.Context, copy, _, _ string) ([]string, error) {
	a.runs = append(a.runs, "changed "+copy)
	return nil, nil
}

// invariant: a name that would lay a copy anywhere but in its own folder right under the folder of the copies is
// refused by the adapter itself, whatever handed it: git never runs, the door never opens, and nothing is made.
func TestACopyNeverLeavesTheFolderOfTheCopies(t *testing.T) {
	above := t.TempDir()
	at := filepath.Join(above, "sources")
	opened := []string{}
	for _, name := range []string{"../x", "..", ".", "", "a/b", "x/.", "../sources/x"} {
		git := &asked{}
		copies := Copies{Git: git, Copies: contract.Copies{At: at, Open: func(path string) (contract.Folder, error) {
			opened = append(opened, path)
			return nil, contract.ErrNoFolder
		}}}
		if _, err := copies.Fetch(context.Background(), name, "https://github.com/acme/tools.git"); err == nil {
			t.Errorf("fetch %q was taken", name)
		}
		if _, err := copies.Changed(context.Background(), name, "c0", "c1"); err == nil {
			t.Errorf("changed %q was taken", name)
		}
		if _, err := copies.Tree(name, ""); err == nil {
			t.Errorf("tree %q was taken", name)
		}
		if len(git.runs) > 0 {
			t.Errorf("%q: git ran %v", name, git.runs)
		}
	}
	if len(opened) > 0 {
		t.Errorf("the door opened %v", opened)
	}
	if made, _ := os.ReadDir(above); len(made) > 0 {
		t.Errorf("a copy was made outside its folder: %v", made)
	}
}
