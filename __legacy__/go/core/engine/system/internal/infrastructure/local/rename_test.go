package local

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"golang.org/x/sys/unix"
)

// invariant: the rename a new file and an unpacked folder land by never replaces what is at its name, on this
// system's own call: a file onto a file and a folder onto a folder are refused, both left as they were, and a name
// nothing holds is taken.
func TestARenameNeverReplaces(t *testing.T) {
	root := t.TempDir()
	lay := func(name, data string) {
		if err := os.WriteFile(filepath.Join(root, name), []byte(data), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	holds := func(name string) string {
		data, err := os.ReadFile(filepath.Join(root, name))
		if err != nil {
			return "<" + err.Error() + ">"
		}
		return string(data)
	}
	lay("new", "new")
	lay("theirs", "theirs")
	for _, folder := range []string{"made", "kept"} {
		if err := os.Mkdir(filepath.Join(root, folder), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	lay("made/a", "a")
	lay("kept/b", "b")
	dir, err := unix.Open(root, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_CLOEXEC, 0)
	if err != nil {
		t.Fatal(err)
	}
	defer unix.Close(dir)

	if err := exclusive(dir, "new", "theirs"); !errors.Is(err, unix.EEXIST) {
		t.Errorf("a file onto a file: got %v, want EEXIST", err)
	}
	if holds("new") != "new" || holds("theirs") != "theirs" {
		t.Errorf("after the refusal: new holds %q, theirs %q", holds("new"), holds("theirs"))
	}
	if err := exclusive(dir, "made", "kept"); !errors.Is(err, unix.EEXIST) && !errors.Is(err, unix.ENOTEMPTY) {
		t.Errorf("a folder onto a folder: got %v, want EEXIST", err)
	}
	if holds("made/a") != "a" || holds("kept/b") != "b" {
		t.Errorf("after the refusal: made/a holds %q, kept/b %q", holds("made/a"), holds("kept/b"))
	}
	if err := exclusive(dir, "new", "free"); err != nil || holds("free") != "new" {
		t.Errorf("a name nothing holds: got %v, and it holds %q", err, holds("free"))
	}
}
