package specs_test

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/primitives/library/internal/application/gateway"
	"spwn.sh/primitives/library/internal/infrastructure/files"
)

// invariant: a file of the owner is never written over: a path that holds a file, a folder or a link is refused and
// left byte for byte as it was, and nothing is written outside his folder.
func TestAFileOfYoursIsNeverWrittenOver(t *testing.T) {
	root, outside := t.TempDir(), t.TempDir()
	yours := files.Yours{Root: root}
	if err := yours.Create("packs/web.yaml", []byte("kind: pack\n")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(outside, "target.yaml"), filepath.Join(root, "packs", "link.yaml")); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(root, "packs", "folder.yaml"), 0o755); err != nil {
		t.Fatal(err)
	}
	for _, held := range []string{"packs/web.yaml", "packs/link.yaml", "packs/folder.yaml"} {
		if err := yours.Create(held, []byte("kind: pack\nreplaced: true\n")); !errors.Is(err, gateway.ErrExists) {
			t.Errorf("%s: %v, want it refused as held", held, err)
		}
	}
	if text, err := os.ReadFile(filepath.Join(root, "packs", "web.yaml")); err != nil || string(text) != "kind: pack\n" {
		t.Errorf("the file of yours reads %q, %v", text, err)
	}
	if _, err := os.Stat(filepath.Join(outside, "target.yaml")); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("a file was written outside the folder of yours: %v", err)
	}
	if err := yours.Create("../escape.yaml", []byte("kind: pack\n")); err == nil {
		t.Error("a file was created outside the folder of yours")
	}
}
