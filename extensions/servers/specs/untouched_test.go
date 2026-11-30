package specs_test

import (
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/servers"
	"spwn.sh/specs/systems"
	"spwn.sh/specs/systems/program"
	"spwn.sh/specs/systems/released"
)

// invariant: before Spwn Next replaces the released Spwn on this Mac its tree is the released Spwn's: in a home seeded
// with that whole tree, This Mac is enabled as a server, listed, given its check again and disabled, and every file of
// the home is the same bytes with the same mode, and no file is added.
func TestTheReleasedTreeIsTheSameBytesAfterEveryCall(t *testing.T) {
	home := t.TempDir()
	for name, content := range released.Tree {
		at := filepath.Join(home, name)
		if err := os.MkdirAll(filepath.Dir(at), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	seen := tree(t, home)
	system := systems.MacOS()
	system.Ground.Listening = []program.Listener{{Address: "127.0.0.1", Port: 50080, HTTP: 200}}
	mac := extensiontest.NewMachine(extension.ThisMac, servers.Extension()).On(system).Homed(home)
	for _, args := range [][]string{
		{"enable", "--on", extension.ThisMac, "--check", "http://127.0.0.1:50080/health", "--confirm", extension.ThisMac},
		{"list", "--on", extension.ThisMac},
		{"enable", "--on", extension.ThisMac, "--check", "https://web.invalid/health", "--confirm", extension.ThisMac},
		{"disable", "--on", extension.ThisMac, "--yes"},
	} {
		if exit, _, refused := mac.Command(append([]string{"servers"}, args...)...); exit != 0 {
			t.Errorf("servers %s: exit %d: %s", args[0], exit, refused)
		}
	}
	if after := tree(t, home); !maps.Equal(seen, after) {
		t.Errorf("a call of servers changed the tree of the home")
	}
}

// value: every file below a folder, by its path from it, as its mode and its bytes.
func tree(t *testing.T, home string) map[string]string {
	t.Helper()
	files := map[string]string{}
	err := filepath.WalkDir(home, func(at string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		read, err := os.ReadFile(at)
		below, _ := filepath.Rel(home, at)
		files[below] = info.Mode().String() + " " + string(read)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return files
}
