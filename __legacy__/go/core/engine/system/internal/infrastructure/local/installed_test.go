package local_test

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/internal/infrastructure/local"
	"spwn.sh/core/kernel/failure"
)

// value: the device and inode of what is at path, as the system says them.
func identified(t *testing.T, path string) contract.Identity {
	t.Helper()
	var stat unix.Stat_t
	if err := unix.Stat(path, &stat); err != nil {
		t.Fatal(err)
	}
	return contract.Identity{Device: uint64(stat.Dev), Inode: stat.Ino}
}

// invariant: a program installed is read through its links to the one file they lead to, and that file's owner, mode,
// first four bytes, device and inode, and its folder's, are said whatever the umask; nothing at the path, or a link to nothing, is not there; a folder
// is no file, and a path that is not absolute and clean is refused; nothing read is ever run.
func TestAProgramInstalledIsReadThroughItsLinksAndNeverRun(t *testing.T) {
	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	ran := filepath.Join(root, "ran")
	cellar := filepath.Join(root, "Cellar", "tart")
	if err := os.MkdirAll(filepath.Dir(cellar), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(filepath.Dir(cellar), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(cellar, []byte("#!/bin/sh\n: > '"+ran+"'\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(cellar, 0o775); err != nil {
		t.Fatal(err)
	}
	place := filepath.Join(root, "tart")
	if err := os.Symlink(cellar, place); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	installed, there, err := local.Installs{}.Installed(ctx, place)
	if err != nil || !there {
		t.Fatalf("Installed(%s) = %v, %v; want it there", place, there, err)
	}
	if installed.Path != cellar || installed.Owner != contract.Self || installed.Permissions != 0o775 || !bytes.Equal(installed.Head, []byte("#!/b")) {
		t.Errorf("Installed(%s) = %+v; want %s, self, 0775, its first four bytes", place, installed, cellar)
	}
	if installed.FolderOwner != contract.Self || installed.FolderPermissions != 0o750 {
		t.Errorf("Installed(%s) says its folder is %s with %o; want self, 0750", place, installed.FolderOwner, installed.FolderPermissions)
	}
	if file, folder := identified(t, cellar), identified(t, filepath.Dir(cellar)); installed.File != file || installed.Folder != folder || file == folder {
		t.Errorf("Installed(%s) is file %+v in folder %+v; want file %+v in folder %+v", place, installed.File, installed.Folder, file, folder)
	}
	if _, err := os.Stat(ran); err == nil {
		t.Error("the program read was run")
	}
	short := filepath.Join(root, "short")
	if err := os.WriteFile(short, []byte{0x7f}, 0o700); err != nil {
		t.Fatal(err)
	}
	if installed, _, err := (local.Installs{}).Installed(ctx, short); err != nil || !bytes.Equal(installed.Head, []byte{0x7f}) {
		t.Errorf("Installed of a file of one byte = %+v, %v; want its one byte", installed, err)
	}
	if err := os.Symlink(filepath.Join(root, "gone"), filepath.Join(root, "dangling")); err != nil {
		t.Fatal(err)
	}
	for _, nothing := range []string{filepath.Join(root, "nothing"), filepath.Join(root, "dangling")} {
		if _, there, err := (local.Installs{}).Installed(ctx, nothing); there || err != nil {
			t.Errorf("Installed(%s) = %v, %v; want not there, and no error", nothing, there, err)
		}
	}
	for place, want := range map[string]failure.Mode{filepath.Join(root, "Cellar"): contract.NotAFile, "tart": contract.Outside, root + "/./tart": contract.Outside} {
		var known *failure.Error
		if _, _, err := (local.Installs{}).Installed(ctx, place); !errors.As(err, &known) || known.Mode.Code != want.Code {
			t.Errorf("Installed(%s) = %v; want %s", place, err, want.Code)
		}
	}
}
