package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/machine/setup"
)

// value: the door on a folder as a proof holds it: it makes folders below its root and does nothing else; the real
// door is proved in `app/specs/init_test.go`.
type door struct {
	system.Files
	root string
}

func (d door) Make(_ context.Context, folder string) error {
	return os.MkdirAll(filepath.Join(d.root, folder), 0o700)
}

func opened(root string) (system.Files, error) { return door{root: root}, nil }

func program(t *testing.T, shelf record.Shelf) (home string, run func(args ...string) (int, string, string)) {
	t.Helper()
	home = t.TempDir()
	calls := setup.Compose(setup.Given{Shelf: shelf, Home: home, Data: filepath.Join(home, ".local", "share", "spwn-next"), Open: opened})
	run = func(args ...string) (int, string, string) {
		exit, answered, refused := command.Program{Name: "spwn", Calls: calls, Excepted: map[string]string{"init": "setup.init"}}.Told(context.Background(), args)
		return int(exit), strings.TrimSpace(answered), refused
	}
	return home, run
}

// value: every row the shelf holds, as `<store> <key> <document>`.
func rows(t *testing.T, shelf record.Shelf) []string {
	t.Helper()
	all, err := shelf.All(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	said := []string{}
	for _, row := range all {
		said = append(said, row.Store+" "+row.Key+" "+string(row.Document))
	}
	return said
}

// value: every path below a folder, each with its type, sorted.
func listed(t *testing.T, root string) []string {
	t.Helper()
	var paths []string
	err := filepath.WalkDir(root, func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		relative, _ := filepath.Rel(root, path)
		paths = append(paths, relative+" "+entry.Type().String())
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	slices.Sort(paths)
	return paths
}

// invariant: the first run keeps the name in one record of the memory and makes the folders of the program's data,
// and nothing else below the home; a second run with no name or the same name leaves the same.
func TestInitNamesThisMacAndMakesTheFoldersOfItsData(t *testing.T) {
	shelf := record.InProcess()
	home, run := program(t, shelf)
	want := `{"name":"macbook","folders":["~/.local/share/spwn-next","~/.local/share/spwn-next/vms","~/.local/share/spwn-next/sources"]}`
	if exit, answered, refused := run("init", "--name", "macbook"); exit != 0 || answered != want {
		t.Fatalf("exit %d, answered %s, refused %q", exit, answered, refused)
	}
	first := listed(t, home)
	if !slices.Equal(first, []string{". d---------", ".local d---------", ".local/share d---------", ".local/share/spwn-next d---------", ".local/share/spwn-next/sources d---------", ".local/share/spwn-next/vms d---------"}) {
		t.Errorf("the home holds %v", first)
	}
	kept := []string{`setup.name this-mac {"kind":"this-mac","name":"macbook"}`}
	if got := rows(t, shelf); !slices.Equal(got, kept) {
		t.Errorf("the memory holds %v", got)
	}
	for _, args := range [][]string{{"init"}, {"init", "--name", "macbook"}} {
		if exit, answered, _ := run(args...); exit != 0 || answered != want {
			t.Errorf("%v again: exit %d, answered %s", args, exit, answered)
		}
	}
	if again := listed(t, home); !slices.Equal(again, first) {
		t.Errorf("a second run changed the home: %v", again)
	}
	if got := rows(t, shelf); !slices.Equal(got, kept) {
		t.Errorf("a second run changed the memory: %v", got)
	}
	if exit, answered, _ := run("init", "--name", "studio"); exit != 0 || !strings.HasPrefix(answered, `{"name":"studio",`) {
		t.Errorf("a run with another name: exit %d, answered %s", exit, answered)
	}
	if got := rows(t, shelf); !slices.Equal(got, []string{`setup.name this-mac {"kind":"this-mac","name":"studio"}`}) {
		t.Errorf("a rename left %v", got)
	}
}

// invariant: a run is judged before anything is kept or made: with no name given and none kept, or with a name that
// is no word, it is refused, nothing is kept and the home holds what it held.
func TestInitRefusesBeforeAnythingIsWritten(t *testing.T) {
	for _, c := range []struct {
		args    []string
		refused string
	}{
		{[]string{"init"}, "setup.unnamed"},
		{[]string{"init", "--name", "Mac Book"}, "setup.bad-name: Mac Book"},
		{[]string{"init", "--name", "../vms"}, "setup.bad-name: ../vms"},
	} {
		shelf := record.InProcess()
		home, run := program(t, shelf)
		if exit, _, refused := run(c.args...); exit != 2 || refused != c.refused {
			t.Errorf("%v: exit %d, refused %q", c.args, exit, refused)
		}
		if got := rows(t, shelf); len(got) != 0 {
			t.Errorf("%v: kept %v", c.args, got)
		}
		if paths := listed(t, home); !slices.Equal(paths, []string{". d---------"}) {
			t.Errorf("%v: the home holds %v", c.args, paths)
		}
	}
}

// invariant: the plan of a first run says the name and the folders, and keeps and makes nothing.
func TestThePlanOfInitKeepsAndMakesNothing(t *testing.T) {
	shelf := record.InProcess()
	home, run := program(t, shelf)
	exit, answered, refused := run("init", "--name", "macbook", "--plan")
	if exit != 0 || !strings.Contains(answered, "keep the name macbook in the memory of the engine") || !strings.Contains(answered, `"~/.local/share/spwn-next/vms"`) {
		t.Errorf("exit %d, answered %s, refused %q", exit, answered, refused)
	}
	if got := rows(t, shelf); len(got) != 0 || !slices.Equal(listed(t, home), []string{". d---------"}) {
		t.Errorf("a plan kept %v and left %v", got, listed(t, home))
	}
}

// invariant: a home of data that is not below the home refuses the run before the door is opened.
func TestAFolderOfDataOutsideTheHomeIsRefused(t *testing.T) {
	home := t.TempDir()
	calls := setup.Compose(setup.Given{Shelf: record.InProcess(), Home: home, Data: filepath.Dir(home), Open: opened})
	exit, _, refused := command.Program{Name: "spwn", Calls: calls, Excepted: map[string]string{"init": "setup.init"}}.Told(context.Background(), []string{"init", "--name", "macbook"})
	if exit != 2 || refused != "setup.no-home: "+home {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
}
