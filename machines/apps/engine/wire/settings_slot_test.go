package wire

import (
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// value: the Go files of the settings family that own the slot: its model,
// its contract and its calls, and the catalog's file of the family's
// vocabulary; never an adapter, which is what fills it.
func slotOwnersFiles(t *testing.T) map[string]string {
	t.Helper()
	out := map[string]string{}
	read := func(file string) {
		body, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		out[file] = string(body)
	}
	read(filepath.Join("..", "catalog", "settings.go"))
	family := filepath.Join("..", "settings")
	err := filepath.WalkDir(family, func(file string, d fs.DirEntry, err error) error {
		switch {
		case err != nil:
			return err
		case d.IsDir() && file == filepath.Join(family, "adapter"):
			return fs.SkipDir
		case !d.IsDir() && strings.HasSuffix(file, ".go"):
			read(file)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return out
}

// invariant: the family that owns the slot settings.effect knows no filler
// by name: the key of every effect the composition lists is written in its
// adapter and its package document, and nowhere in the owner's code.
func TestTheSettingsFamilyNamesNoEffectThatFillsItsSlot(t *testing.T) {
	owners := slotOwnersFiles(t)
	if len(owners) < 20 {
		t.Fatalf("read %d files of the settings family; want its model, contract and calls", len(owners))
	}
	filled := machine{stores: &stores{}}.effects()
	if len(filled) == 0 {
		t.Fatal("the composition lists no effect")
	}
	for _, a := range filled {
		key := string(a.Kind())
		if _, name, ok := strings.Cut(key, ":"); ok {
			key = name
		}
		for file, body := range owners {
			if strings.Contains(body, `"`+key+`"`) {
				t.Errorf("%s names %q, a key that fills the slot: only its adapter and its package document may", file, key)
			}
		}
	}
}
