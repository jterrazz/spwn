package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/app"
	"spwn.sh/core"
	"spwn.sh/core/kernel/command"
)

// value: what a file outside every source holds, which no read of the Library may ever say.
const secret = "kind: plugin\nsummary: 'the secret outside'\n"

// value: the Library of the composed program, told one command in a project made for the run.
func shelved(t *testing.T, project string, args ...string) (int, string, string) {
	t.Helper()
	composed, err := app.Over(core.World{Project: project})
	if err != nil {
		t.Fatal(err)
	}
	exit, answered, refused := command.Program{Name: "spwn", Calls: composed.Calls}.Told(context.Background(), args)
	return int(exit), answered, refused
}

func lay(t *testing.T, file, text string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(file, []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
}

// invariant: a link inside a source is refused, never read: a file of the owner's folder, or of a folder he names,
// that is a link to a file outside, or a second name of one, is said as a fault, and what it points at is never read.
func TestALinkInsideASourceIsRefusedAndWhatItPointsAtIsNeverRead(t *testing.T) {
	outside := filepath.Join(t.TempDir(), "secret.yaml")
	lay(t, outside, secret)
	for _, how := range []struct {
		name string
		make func(target, at string) error
	}{{"a link", os.Symlink}, {"a second name", os.Link}} {
		t.Run(how.name, func(t *testing.T) {
			project, named := t.TempDir(), t.TempDir()
			for _, root := range []string{project, named} {
				lay(t, filepath.Join(root, "plugins", "lint.yaml"), "kind: plugin\nsummary: 'Lint.'\n")
				if err := how.make(outside, filepath.Join(root, "plugins", "stolen.yaml")); err != nil {
					t.Fatal(err)
				}
			}
			for _, args := range [][]string{{"library", "validate"}, {"library", "validate", named}, {"library", "show", "stolen"}, {"library", "list"}} {
				exit, answered, refused := shelved(t, project, args...)
				if strings.Contains(answered+refused, "secret outside") {
					t.Errorf("%v read the file a link points at: %s%s", args, answered, refused)
				}
				if args[1] == "validate" && exit == 0 {
					t.Errorf("%v accepted a source holding %s: %s", args, how.name, answered)
				}
			}
			if read, err := os.ReadFile(outside); err != nil || string(read) != secret {
				t.Errorf("the file outside changed: %q, %v", read, err)
			}
		})
	}
}

// invariant: a Machinefile of the Library is the one file of its entry under `machinefiles/`, read by its name: a bare
// name is the owner's own, and a name the Library does not hold, or holds as another kind, is no Machinefile.
func TestAMachinefileOfTheLibraryIsReadByItsName(t *testing.T) {
	ctx := context.Background()
	project := t.TempDir()
	lay(t, filepath.Join(project, "machinefiles", "dev.yaml"), "kind: machinefile\nsummary: 'Mine.'\nplugins: [git]\n")
	lay(t, filepath.Join(project, "plugins", "lint.yaml"), "kind: plugin\nsummary: 'Lint.'\n")
	read, err := app.Shelve(app.Shelf{Project: project})
	if err != nil {
		t.Fatal(err)
	}
	raw, found, err := read.Machinefile(ctx, "dev")
	if err != nil || !found || !strings.Contains(string(raw), "plugins: [git]") {
		t.Fatalf("Machinefile(dev) = %q, %v, %v; want the owner's file", raw, found, err)
	}
	for _, name := range []string{"lint", "none"} {
		if raw, found, err := read.Machinefile(ctx, name); found || err != nil {
			t.Errorf("Machinefile(%s) = %q, %v, %v; want none", name, raw, found, err)
		}
	}
}

// invariant: a file of the owner is never written over: `library new` on a path that holds a file, a link or a
// second name of a file outside is refused, and both are left byte for byte.
func TestAFileOfYoursIsNeverWrittenOver(t *testing.T) {
	outside := filepath.Join(t.TempDir(), "secret.yaml")
	lay(t, outside, secret)
	project := t.TempDir()
	lay(t, filepath.Join(project, "packs", "web.yaml"), "kind: pack\n")
	if err := os.Symlink(outside, filepath.Join(project, "packs", "linked.yaml")); err != nil {
		t.Fatal(err)
	}
	if err := os.Link(outside, filepath.Join(project, "packs", "named.yaml")); err != nil {
		t.Fatal(err)
	}
	for _, held := range []string{"web", "linked", "named"} {
		if exit, answered, _ := shelved(t, project, "library", "new", "pack", held); exit == 0 {
			t.Errorf("library new pack %s wrote over what the path holds: %s", held, answered)
		}
	}
	if read, err := os.ReadFile(filepath.Join(project, "packs", "web.yaml")); err != nil || string(read) != "kind: pack\n" {
		t.Errorf("the file of yours reads %q, %v", read, err)
	}
	if read, err := os.ReadFile(outside); err != nil || string(read) != secret {
		t.Errorf("the file outside reads %q, %v", read, err)
	}
	if exit, _, refused := shelved(t, project, "library", "new", "pack", "fresh"); exit != 0 {
		t.Errorf("library new pack fresh: %s", refused)
	}
}
