package local

import (
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func twoNames(t *testing.T) (dir, at, other string) {
	t.Helper()
	dir, at = oldFile(t)
	other = filepath.Join(dir, "dotfiles-zshrc")
	if err := os.Link(at, other); err != nil {
		t.Skipf("this volume makes no hard link: %v", err)
	}
	return dir, at, other
}

func holds(t *testing.T, want string, files ...string) {
	t.Helper()
	for _, f := range files {
		if data, err := os.ReadFile(f); err != nil || string(data) != want {
			t.Errorf("%s holds %q, %v; want %q", filepath.Base(f), data, err, want)
		}
	}
}

func TestAReplaceOfAFileOfTwoNamesLeavesBothNamesOnTheNewBytes(t *testing.T) {
	dir, at, other := twoNames(t)
	if err := (disk{}).Replace(at, []byte("new\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	holds(t, "new\n", at, other)
	if left := names(t, dir); !slices.Equal(left, []string{".zshrc", "dotfiles-zshrc"}) {
		t.Errorf("left %v in the folder, want the two names alone", left)
	}
}

func TestAWriteThroughAFileOfTwoNamesThatFailsMidwayLeavesBothOnTheOldBytes(t *testing.T) {
	dir, at, other := twoNames(t)
	full, failed := errors.New("no space left on device"), false
	d := durable{sync: func(f *os.File) error {
		if f.Name() == at && !failed {
			failed = true
			return full
		}
		return f.Sync()
	}}
	if err := d.replace(at, []byte("new\n"), 0o644); !errors.Is(err, full) {
		t.Fatalf("replace = %v, want the disk's error", err)
	}
	holds(t, "old\n", at, other)
	if left := names(t, dir); !slices.Equal(left, []string{".zshrc", "dotfiles-zshrc"}) {
		t.Errorf("left %v in the folder, want the two names alone", left)
	}
}

func TestAWriteThroughThatCannotBePutBackNamesTheFileThatKeepsTheOldBytes(t *testing.T) {
	dir, at, _ := twoNames(t)
	full := errors.New("no space left on device")
	d := durable{sync: func(f *os.File) error {
		if f.Name() == at {
			return full
		}
		return f.Sync()
	}}
	err := d.replace(at, []byte("new\n"), 0o644)
	if !errors.Is(err, full) {
		t.Fatalf("replace = %v, want the disk's error", err)
	}
	kept := slices.DeleteFunc(names(t, dir), func(n string) bool { return n == ".zshrc" || n == "dotfiles-zshrc" })
	if len(kept) != 1 {
		t.Fatalf("the folder holds %v beside the two names, want the one file that keeps the old bytes", kept)
	}
	holds(t, "old\n", filepath.Join(dir, kept[0]))
	if !strings.Contains(err.Error(), filepath.Join(dir, kept[0])) {
		t.Errorf("the error %q does not name %s, where the old bytes are", err, kept[0])
	}
}
