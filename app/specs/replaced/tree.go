package replaced

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// value: the tree of the released Spwn laid in a home: its folder of machines with one machine, its configuration and
// its disk, and its `tart` that forces that folder; the names of what was laid, below the home.
func Tree(t *testing.T, home string) []string {
	t.Helper()
	files := map[string]string{
		".local/share/station/vms/theirs/config.json": `{"os":"darwin"}`,
		".local/share/station/vms/theirs/disk.img":    "the disk of a machine the released Spwn runs",
		".local/bin/tart": "#!/bin/sh\nexec /released/tart \"$@\"\n",
	}
	var names []string
	for name, content := range files {
		at := filepath.Join(home, name)
		if err := os.MkdirAll(filepath.Dir(at), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(content), 0o755); err != nil {
			t.Fatal(err)
		}
		names = append(names, name)
	}
	return names
}

// value: the place the released Spwn's engine answers at in a home: its socket in the folder of its state.
func Socket(home string) string {
	return filepath.Join(home, ".local", "state", "station", "engine.sock")
}

// value: whether a path of a home is of the released Spwn's tree: its folder of machines or the folder of its programs.
func Of(name string) bool {
	return name == ".local/bin" || name == ".local/share/station" || strings.HasPrefix(name, ".local/share/station/")
}
