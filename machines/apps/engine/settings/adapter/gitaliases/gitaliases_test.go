package gitaliases_test

import (
	"context"
	"errors"
	"io/fs"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/gitaliases"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract/contracttest"
)

type memory struct{ files map[string][]byte }

func (m *memory) ReadFile(p string) ([]byte, error) {
	if b, ok := m.files[p]; ok {
		return b, nil
	}
	return nil, &fs.PathError{Op: "open", Path: p, Err: fs.ErrNotExist}
}

func (m *memory) WriteFile(p string, b []byte, _ fs.FileMode) error {
	m.files[p] = append([]byte(nil), b...)
	return nil
}

func (*memory) MkdirAll(string, fs.FileMode) error { return nil }

func (*memory) Readlink(string) (string, error) { return "", fs.ErrInvalid }

func (m *memory) Replace(p string, b []byte, perm fs.FileMode) error { return m.WriteFile(p, b, perm) }

// value: a disk that fills as a file is written: a write in place has
// already cut the file and leaves half of the new text, and a replace,
// which writes beside the file, leaves it as it was.
type fullDisk struct{ *memory }

var errFull = errors.New("no space left on device")

func (f fullDisk) WriteFile(p string, b []byte, _ fs.FileMode) error {
	f.files[p] = append([]byte(nil), b[:len(b)/2]...)
	return errFull
}

func (fullDisk) Replace(string, []byte, fs.FileMode) error { return errFull }

func TestAStartLineWithNoEndIsRefusedAndTheOwnersLinesAfterItAreKept(t *testing.T) {
	ctx := context.Background()
	orphan := owners + "# >>> station git-shortcuts >>>\n[core]\n\teditor = vim\n"
	files := &memory{files: map[string][]byte{"/home/u/.gitconfig": []byte(orphan)}}
	a := gitaliases.New(files, "/home/u")

	change, err := a.Apply(ctx, pkg(), nil, settings.Write{})
	if err == nil || len(change.Steps) != 0 {
		t.Fatalf("Apply = %+v, %v; want it refused, with no step", change, err)
	}
	for _, word := range []string{"~/.gitconfig", "# >>> station git-shortcuts >>>", "# <<< station git-shortcuts <<<"} {
		if !strings.Contains(err.Error(), word) {
			t.Errorf("the refusal %q does not name %s", err, word)
		}
	}
	if got := string(files.files["/home/u/.gitconfig"]); got != orphan {
		t.Errorf("after the refused apply the owner's file holds\n%q\nwant it as it was\n%q", got, orphan)
	}
	if _, err = a.Undo(ctx, pkg()); err != nil {
		t.Fatal(err)
	}
	if got := string(files.files["/home/u/.gitconfig"]); got != orphan {
		t.Errorf("after off the owner's file holds\n%q\nwant it as it was\n%q", got, orphan)
	}
}

func TestAWriteThatFailsMidwayLeavesTheOwnersGitFileAsItWas(t *testing.T) {
	ctx := context.Background()
	files := &memory{files: map[string][]byte{"/home/u/.gitconfig": []byte(owners)}}

	if _, err := gitaliases.New(fullDisk{files}, "/home/u").Apply(ctx, pkg(), nil, settings.Write{}); !errors.Is(err, errFull) {
		t.Errorf("Apply = %v, want the disk's refusal", err)
	}
	if got := string(files.files["/home/u/.gitconfig"]); got != owners {
		t.Errorf("after the failed apply the owner's file holds\n%q\nwant it as it was", got)
	}

	if _, err := gitaliases.New(files, "/home/u").Apply(ctx, pkg(), nil, settings.Write{}); err != nil {
		t.Fatal(err)
	}
	applied := string(files.files["/home/u/.gitconfig"])
	change, err := gitaliases.New(fullDisk{files}, "/home/u").Undo(ctx, pkg())
	if !errors.Is(err, errFull) || len(change.Steps) != 0 {
		t.Errorf("Undo = %+v, %v; want the disk's refusal and no step", change, err)
	}
	if got := string(files.files["/home/u/.gitconfig"]); got != applied {
		t.Errorf("after the failed off the owner's file holds\n%q\nwant it as it was\n%q", got, applied)
	}
}

const owners = "[user]\n\tname = Owner\n[alias]\n\tco = checkout\n"

func pkg() catalog.Setting {
	c, err := catalog.Builtin()
	if err != nil {
		panic(err)
	}
	it, _ := c.Setting(catalog.GitShortcutsSetting)
	return it
}

func TestApplier(t *testing.T) {
	contracttest.Applier(t, func(*testing.T) contracttest.Opened {
		files := &memory{files: map[string][]byte{"/home/u/.gitconfig": []byte(owners)}}
		edit := func(*testing.T) {
			text := string(files.files["/home/u/.gitconfig"])
			files.files["/home/u/.gitconfig"] = []byte(strings.Replace(text, "-m WIP", "-m mine", 1))
		}
		return contracttest.Opened{Applier: gitaliases.New(files, "/home/u"), Package: pkg(), Edit: edit}
	})
}

func TestTheOwnersOwnConfigStaysAroundStationsBlock(t *testing.T) {
	ctx := context.Background()
	files := &memory{files: map[string][]byte{"/home/u/.gitconfig": []byte(owners)}}
	a := gitaliases.New(files, "/home/u")

	if _, err := a.Apply(ctx, pkg(), nil, settings.Write{}); err != nil {
		t.Fatal(err)
	}
	applied := string(files.files["/home/u/.gitconfig"])
	if !strings.HasPrefix(applied, owners) || !strings.Contains(applied, "\tfeat = \"!f() { git add . && git commit -m \\\"feat: $*\\\"; }; f\"\n") {
		t.Fatalf("applied:\n%s", applied)
	}
	if _, err := a.Undo(ctx, pkg()); err != nil {
		t.Fatal(err)
	}
	if got := string(files.files["/home/u/.gitconfig"]); got != owners {
		t.Fatalf("undone:\n%s\nwant the owner's file as it was", got)
	}
}
