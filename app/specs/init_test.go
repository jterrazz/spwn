package specs_test

import (
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/specs/systems/released"
)

// invariant: the first run reads nothing of the released Spwn's tree and writes nothing of it. A home seeded with that
// whole tree, its folder of state closed to everyone, sees the engine opened, `init` run twice and the preferences
// read; then every seeded path is the same bytes with the same time of change, and every new path lies under one of
// the four `spwn-next` folders, the folders of data among them.
func TestInitWritesNothingOfTheReleasedTree(t *testing.T) {
	binary := build(t, root)
	home := homed(t)
	seeded(t, home)
	before := inventory(t, home)
	theirs := filepath.Join(home, ".local/state", released.Leaf)
	if err := os.Chmod(theirs, 0); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(theirs, 0o700) })
	p := place{home: home, socket: filepath.Join(home, ".local/state/spwn-next/engine.sock"), lock: filepath.Join(home, ".local/state/spwn-next/engine.lock")}
	adds := defaults(home)

	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	for _, c := range []struct {
		args   []string
		answer string
	}{
		{[]string{"init", "--name", "macbook", "--json"}, `{"data":{"name":"macbook","from":"memory","folders":["~/.local/share/spwn-next","~/.local/share/spwn-next/vms","~/.local/share/spwn-next/sources"]}`},
		{[]string{"init", "--json"}, `{"data":{"name":"macbook","from":"memory",`},
		{[]string{"preferences", "show", "--json"}, `{"data":{"file":"","keys":[{"name":"name","value":"macbook","from":"memory",`},
	} {
		exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, c.args, adds...)
		if exit != 0 || !strings.HasPrefix(stdout, c.answer) {
			t.Errorf("spwn-next %v: exit %d\n%s%s", c.args, exit, stdout, stderr)
		}
	}
	if exit, stderr := ended(t, p.pid(t), closed); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}

	if err := os.Chmod(theirs, 0o700); err != nil {
		t.Fatal(err)
	}
	after := inventory(t, home)
	for _, finding := range moved(before, after) {
		t.Error(finding)
	}
	for _, folder := range []string{".local/share/spwn-next", ".local/share/spwn-next/vms", ".local/share/spwn-next/sources"} {
		if made, found := after[folder]; !found || !made.mode.IsDir() {
			t.Errorf("init did not make %s", folder)
		}
	}
}
