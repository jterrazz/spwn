package wire

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// value: the Go files that own the slot: the settings family's model, its
// contract and its calls, and the catalog's file of the family's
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
	var walk func(dir string)
	walk = func(dir string) {
		entries, err := os.ReadDir(dir)
		if err != nil {
			t.Fatal(err)
		}
		for _, e := range entries {
			switch at := filepath.Join(dir, e.Name()); {
			case e.IsDir() && e.Name() != "adapter":
				walk(at)
			case !e.IsDir() && strings.HasSuffix(at, ".go"):
				read(at)
			}
		}
	}
	walk(filepath.Join("..", "settings"))
	read(filepath.Join("..", "catalog", "settings.go"))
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
