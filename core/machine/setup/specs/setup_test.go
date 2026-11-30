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
	"spwn.sh/core/machine/setup"
)

// value: the preferences of this Mac as a proof holds them: what the file gives, what the memory kept, and every keep.
type preferences struct {
	file, kept string
	keeps      []string
}

func (p *preferences) Get(_ context.Context, name string) (string, string, error) {
	switch {
	case name != "name":
		return "", "default", nil
	case p.file != "":
		return p.file, "machinefile", nil
	case p.kept != "":
		return p.kept, "memory", nil
	}
	return "", "default", nil
}

func (p *preferences) Keep(_ context.Context, name, value string) error {
	p.keeps = append(p.keeps, name+"="+value)
	p.kept = value
	return nil
}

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

func program(t *testing.T, held *preferences) (home string, run func(args ...string) (int, string, string)) {
	t.Helper()
	home = t.TempDir()
	calls := setup.Compose(setup.Given{Preferences: held, Home: home, Data: filepath.Join(home, ".local", "share", "spwn-next"), Open: opened})
	run = func(args ...string) (int, string, string) {
		exit, answered, refused := command.Program{Name: "spwn", Calls: calls, Excepted: map[string]string{"init": "setup.init"}}.Told(context.Background(), args)
		return int(exit), strings.TrimSpace(answered), refused
	}
	return home, run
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

// invariant: the first run keeps the name in the memory and makes the folders of the program's data, and nothing
// else below the home; a second run with the same name leaves the same, and keeps it again.
func TestInitNamesThisMacAndMakesTheFoldersOfItsData(t *testing.T) {
	held := &preferences{}
	home, run := program(t, held)
	want := `{"name":"macbook","from":"memory","folders":["~/.local/share/spwn-next","~/.local/share/spwn-next/vms","~/.local/share/spwn-next/sources"]}`
	if exit, answered, refused := run("init", "--name", "macbook"); exit != 0 || answered != want {
		t.Fatalf("exit %d, answered %s, refused %q", exit, answered, refused)
	}
	first := listed(t, home)
	if !slices.Equal(first, []string{". d---------", ".local d---------", ".local/share d---------", ".local/share/spwn-next d---------", ".local/share/spwn-next/sources d---------", ".local/share/spwn-next/vms d---------"}) {
		t.Errorf("the home holds %v", first)
	}
	if exit, answered, _ := run("init"); exit != 0 || answered != want {
		t.Errorf("a second run with no name: exit %d, answered %s", exit, answered)
	}
	if exit, answered, _ := run("init", "--name", "macbook"); exit != 0 || answered != want {
		t.Errorf("a second run with the same name: exit %d, answered %s", exit, answered)
	}
	if again := listed(t, home); !slices.Equal(again, first) {
		t.Errorf("a second run changed the home: %v", again)
	}
	if exit, answered, _ := run("init", "--name", "studio"); exit != 0 || !strings.HasPrefix(answered, `{"name":"studio","from":"memory"`) {
		t.Errorf("a run with another name: exit %d, answered %s", exit, answered)
	}
	if !slices.Equal(held.keeps, []string{"name=macbook", "name=macbook", "name=macbook", "name=studio"}) {
		t.Errorf("kept %v", held.keeps)
	}
}

// invariant: a run is judged before anything is kept or made: with no name given and none kept, with a name that is no
// word, or with a name beside the one the file gives, it is refused, nothing is kept and the home holds what it held.
func TestInitRefusesBeforeAnythingIsWritten(t *testing.T) {
	for _, c := range []struct {
		file    string
		args    []string
		refused string
	}{
		{"", []string{"init"}, "setup.unnamed"},
		{"", []string{"init", "--name", "Mac Book"}, "setup.bad-name: Mac Book"},
		{"", []string{"init", "--name", "../vms"}, "setup.bad-name: ../vms"},
		{"studio", []string{"init", "--name", "macbook"}, "setup.declared: studio"},
	} {
		held := &preferences{file: c.file}
		home, run := program(t, held)
		if exit, _, refused := run(c.args...); exit != 2 || refused != c.refused {
			t.Errorf("%v: exit %d, refused %q", c.args, exit, refused)
		}
		if len(held.keeps) != 0 {
			t.Errorf("%v: kept %v", c.args, held.keeps)
		}
		if paths := listed(t, home); !slices.Equal(paths, []string{". d---------"}) {
			t.Errorf("%v: the home holds %v", c.args, paths)
		}
	}
}

// invariant: a Mac whose file gives its name takes that one and keeps nothing for it; the folders are made all the same.
func TestTheNameTheFileGivesIsTakenAndNothingIsKept(t *testing.T) {
	held := &preferences{file: "studio"}
	_, run := program(t, held)
	for _, args := range [][]string{{"init"}, {"init", "--name", "studio"}} {
		if exit, answered, _ := run(args...); exit != 0 || !strings.HasPrefix(answered, `{"name":"studio","from":"machinefile"`) {
			t.Errorf("%v: exit %d, answered %s", args, exit, answered)
		}
	}
	if len(held.keeps) != 0 {
		t.Errorf("kept %v", held.keeps)
	}
}

// invariant: the plan of a first run says the name and the folders, and keeps and makes nothing.
func TestThePlanOfInitKeepsAndMakesNothing(t *testing.T) {
	held := &preferences{}
	home, run := program(t, held)
	exit, answered, refused := run("init", "--name", "macbook", "--plan")
	if exit != 0 || !strings.Contains(answered, "keep the name macbook in the memory of the engine") || !strings.Contains(answered, `"~/.local/share/spwn-next/vms"`) {
		t.Errorf("exit %d, answered %s, refused %q", exit, answered, refused)
	}
	if len(held.keeps) != 0 || !slices.Equal(listed(t, home), []string{". d---------"}) {
		t.Errorf("a plan kept %v and left %v", held.keeps, listed(t, home))
	}
}

// invariant: a home of data that is not below the home refuses the run before the door is opened.
func TestAFolderOfDataOutsideTheHomeIsRefused(t *testing.T) {
	held := &preferences{}
	home := t.TempDir()
	calls := setup.Compose(setup.Given{Preferences: held, Home: home, Data: filepath.Dir(home), Open: opened})
	exit, _, refused := command.Program{Name: "spwn", Calls: calls, Excepted: map[string]string{"init": "setup.init"}}.Told(context.Background(), []string{"init", "--name", "macbook"})
	if exit != 2 || refused != "setup.no-home: "+home {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
}
