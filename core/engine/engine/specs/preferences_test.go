package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/kernel/command"
)

const file = `"file":"~/.config/spwn-next/preferences.yaml"`

// value: the engine composed on a home of its own, and the preferences file of that home, written by the proof as
// the owner would; the file is left out when `says` is empty.
func preferred(t *testing.T, says string) (run func(args ...string) (int, string, string), home string) {
	t.Helper()
	home = t.TempDir()
	if says != "" {
		folder := filepath.Join(home, ".config", "spwn-next")
		if err := os.MkdirAll(folder, 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(folder, "preferences.yaml"), []byte(says), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	core, err := engine.Over(fake.Configuration{Variables: map[string]string{"HOME": home}}, &fake.Clock{}, engine.World{Project: t.TempDir()}, engine.Spaces{})
	if err != nil {
		t.Fatal(err)
	}
	run = func(args ...string) (int, string, string) {
		exit, answered, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), args)
		return int(exit), strings.TrimSpace(answered), refused
	}
	return run, home
}

// value: every file below a folder with its bytes, to say that a read left them as they were.
func tree(t *testing.T, root string) map[string]string {
	t.Helper()
	files := map[string]string{}
	err := filepath.WalkDir(root, func(path string, entry os.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		read, err := os.ReadFile(path)
		files[path] = string(read)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return files
}

// invariant: with no preferences file, the read says where the file goes and that it is not there, and writes none.
func TestNoPreferencesFileIsNoPreferenceGiven(t *testing.T) {
	run, home := preferred(t, "")
	if exit, answered, refused := run("preferences", "show"); exit != 0 || answered != `{`+file+`,"found":false,"unread":[]}` {
		t.Errorf("exit %d, answered %s, refused %q", exit, answered, refused)
	}
	if written := tree(t, home); len(written) != 0 {
		t.Errorf("the read wrote %v", written)
	}
}

// invariant: a line the program does not read stops nothing: the released program's keys are each said with where
// what they held is written now, any other with no preference of its name; the file is left byte for byte.
func TestALineTheProgramDoesNotReadIsSaidAndStopsNothing(t *testing.T) {
	run, home := preferred(t, "vm_user: you\noff_here: [dock]\ncolour: blue\nname: studio\n")
	before := tree(t, home)
	exit, answered, refused := run("preferences", "show")
	want := `{` + file + `,"found":true,"unread":[` +
		`{"key":"colour","instead":"nothing: no preference has this name, and spwn preferences show lists the ones Spwn reads"},` +
		`{"key":"name","instead":"nothing: spwn init names this Mac, and Spwn keeps the name"},` +
		`{"key":"off_here","instead":"the extensions key of a Machinefile, or spwn extensions off"},` +
		`{"key":"vm_user","instead":"nothing: a machine's user is the one its image makes"}]}`
	if exit != 0 || answered != want {
		t.Errorf("exit %d, answered %s, refused %q", exit, answered, refused)
	}
	if after := tree(t, home); len(after) != 1 || after[filepath.Join(home, ".config", "spwn-next", "preferences.yaml")] != before[filepath.Join(home, ".config", "spwn-next", "preferences.yaml")] {
		t.Errorf("the read changed the home: %v", after)
	}
}

// invariant: a preferences file that is there and cannot be read, here a folder in its place, fails the read, naming
// the file, and the read leaves it as it was.
func TestAPreferencesFileThatCannotBeReadFails(t *testing.T) {
	run, home := preferred(t, "")
	if err := os.MkdirAll(filepath.Join(home, ".config", "spwn-next", "preferences.yaml"), 0o700); err != nil {
		t.Fatal(err)
	}
	if exit, _, refused := run("preferences", "show"); exit != 1 || !strings.HasPrefix(refused, "engine.unreadable-preferences: .config/spwn-next/preferences.yaml") {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if written := tree(t, home); len(written) != 0 {
		t.Errorf("the read wrote %v", written)
	}
}

// invariant: a file that is not one line per name refuses the read whole, naming the file.
func TestAFileThatIsNotLinesOfNamesIsRefused(t *testing.T) {
	for _, says := range []string{"- name\n- colour\n", "name: [unclosed\n"} {
		run, _ := preferred(t, says)
		if exit, _, refused := run("preferences", "show"); exit != 2 || !strings.HasPrefix(refused, "engine.bad-preferences: .config/spwn-next/preferences.yaml") {
			t.Errorf("%q: exit %d, refused %q", says, exit, refused)
		}
	}
}
