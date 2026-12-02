package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"

	"spwn.sh/core/kernel/command"
	"spwn.sh/primitives/library"
	"spwn.sh/primitives/library/contract"
)

// value: a record of the sources as another brick could leave it, written by no `sources add`.
type tampered struct{ held []contract.Kept }

func (r *tampered) List(context.Context) ([]contract.Kept, error) { return r.held, nil }

func (r *tampered) Get(_ context.Context, name string) (contract.Kept, bool, error) {
	for _, one := range r.held {
		if one.Name == name {
			return one, true, nil
		}
	}
	return contract.Kept{}, false, nil
}

func (r *tampered) Follow(_ context.Context, source contract.Kept) error {
	r.held = append(r.held, source)
	return nil
}

func (r *tampered) Forget(context.Context, string) error { return nil }

// value: git that lays a folder where it is told to clone, as the real one does, and counts its runs.
type laying struct{ runs int }

func (g *laying) Clone(_ context.Context, _, into string) error {
	g.runs++
	return os.MkdirAll(into, 0o755)
}

func (g *laying) Fetch(context.Context, string, string) (string, error) {
	g.runs++
	return strings.Repeat("c", 40), nil
}

func (g *laying) Checkout(context.Context, string, string) error {
	g.runs++
	return nil
}

func (g *laying) Head(context.Context, string) (string, error) {
	g.runs++
	return strings.Repeat("c", 40), nil
}

func (g *laying) Changed(context.Context, string, string, string) ([]string, error) {
	g.runs++
	return nil, nil
}

// value: a project that holds nothing.
type bare struct{}

func (bare) List(_ context.Context, folder string) ([]string, error) {
	if folder == "." {
		return []string{}, nil
	}
	return nil, contract.ErrNoFolder
}

func (bare) Read(context.Context, string, int) ([]byte, error) { return nil, os.ErrInvalid }

func (bare) Create(context.Context, string, []byte) error { return os.ErrPermission }

// value: a door that opens a folder only where one stands.
func standing(at string) (contract.Folder, error) {
	if _, err := os.Stat(at); err != nil {
		return nil, contract.ErrNoFolder
	}
	return nil, os.ErrPermission
}

// invariant: the record is read as anyone's: a source it holds that `sources add` would refuse, a name that climbs
// out, an address git would run as a program, a folder outside the repository, is refused by every call that reads it,
// before git runs; nothing is written outside the folder of the copies, and the record is left as it was.
func TestATamperedRecordIsRefusedAndNothingIsWrittenOutside(t *testing.T) {
	commit := strings.Repeat("c", 40)
	for _, held := range []contract.Kept{
		{Name: "../x", Address: tools, Commit: commit},
		{Name: "acme", Address: "ext::sh -c touch% /tmp/x", Commit: commit},
		{Name: "acme", Address: tools, Folder: "../../x", Commit: commit},
	} {
		above := t.TempDir()
		at := filepath.Join(above, "sources")
		if err := os.Mkdir(at, 0o755); err != nil {
			t.Fatal(err)
		}
		git := &laying{}
		record := &tampered{held: []contract.Kept{held}}
		calls := library.Compose(library.Given{
			Shipped: fstest.MapFS{}, Root: "/yours", Project: bare{}, Open: standing,
			Sources: record, Git: git, Copies: contract.Copies{At: at, Open: standing},
		})
		for _, args := range [][]string{{"sources", "update"}, {"sources", "update", held.Name}, {"library", "list"}} {
			exit, answered, _ := command.Program{Name: "spwn", Calls: calls}.Told(context.Background(), args)
			if exit == 0 {
				t.Errorf("%+v: %v took the record as it is: %s", held, args, answered)
			}
		}
		if git.runs > 0 {
			t.Errorf("%+v: git ran %d times", held, git.runs)
		}
		if made, _ := os.ReadDir(above); len(made) != 1 {
			t.Errorf("%+v: written outside the folder of the copies: %v", held, made)
		}
		if made, _ := os.ReadDir(at); len(made) > 0 {
			t.Errorf("%+v: a copy was laid for it: %v", held, made)
		}
		if len(record.held) != 1 || record.held[0] != held {
			t.Errorf("%+v: the record now holds %+v", held, record.held)
		}
	}
}
