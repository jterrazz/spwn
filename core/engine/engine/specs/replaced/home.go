package replaced

import (
	"os"
	"path/filepath"
	"testing"
)

// value: the name the released program gives its command and its folders in a home, the program Spwn Next lives
// beside until the swap.
const released = "station"

// value: the service the released program keeps its items under in the keychain of a Mac, which Spwn Next never
// reaches.
const KeychainService = released

// value: a home of a Mac where the released program runs, in a folder of the proof: the released program's state, data, configuration
// and cache under both shapes of their folders, its command and `tart`'s as the shell scripts they are, and in
// `Applications` the released Spwn's app, `Spwn.app`, and the app of another program. The proof that asks it lays
// Spwn Next's own parts beside them.
func Home(t testing.TB) string {
	t.Helper()
	home, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	for _, folder := range []string{".local/state", ".local/share", ".config", ".cache", ".local/data", ".local/config", ".local/cache"} {
		Lay(t, home, folder+"/"+released+"/kept.json", `{"of":"`+folder+`"}`, 0o600)
	}
	Lay(t, home, ".local/state/"+released+"/logs/engine.log", "a line of the released engine\n", 0o600)
	Lay(t, home, ".local/share/"+released+"/vms/dev/disk.img", "the disk of a machine", 0o600)
	Lay(t, home, ".config/"+released+"/config.yaml", "machines: {}\n", 0o644)
	Lay(t, home, ".cache/"+released+"/releases.json", "[]\n", 0o644)
	Lay(t, home, ".local/bin/"+released, "#!/bin/sh\nexec \"$HOME/.local/share/"+released+"/bin/"+released+"\" \"$@\"\n", 0o755)
	Lay(t, home, ".local/bin/tart", "#!/bin/sh\nexec /opt/homebrew/bin/tart \"$@\"\n", 0o755)
	Lay(t, home, "Applications/Other.app/Contents/Info.plist", "theirs", 0o644)
	for name, mode := range map[string]os.FileMode{"Info.plist": 0o644, "MacOS/Spwn": 0o755, "Resources/bin/" + released: 0o755} {
		Lay(t, home, "Applications/Spwn.app/Contents/"+name, "the released Spwn's "+name, mode)
	}
	return home
}

// value: a file of the home laid with its bytes and exactly its mode, its folders made as it needs them.
func Lay(t testing.TB, home, name, data string, mode os.FileMode) {
	t.Helper()
	if err := os.MkdirAll(filepath.Join(home, filepath.Dir(name)), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(home, name), []byte(data), mode); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(filepath.Join(home, name), mode); err != nil {
		t.Fatal(err)
	}
}
