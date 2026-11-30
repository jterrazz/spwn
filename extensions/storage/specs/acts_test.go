package specs_test

import (
	"crypto/sha256"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/extensions/storage"
	"spwn.sh/extensions/storage/contract"
	"spwn.sh/specs/systems/released"
)

// value: every file under a folder, by its path from it, to the sum of its bytes; a link is named by where it leads.
func sums(t *testing.T, root string) map[string][32]byte {
	t.Helper()
	all := map[string][32]byte{}
	err := filepath.WalkDir(root, func(at string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		name, _ := filepath.Rel(root, at)
		if entry.Type()&fs.ModeSymlink != 0 {
			to, err := os.Readlink(at)
			all[name] = sha256.Sum256([]byte("link " + to))
			return err
		}
		data, err := os.ReadFile(at)
		all[name] = sha256.Sum256(data)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return all
}

// invariant: an erase asks for the plugin's name and lists every folder that goes before anything goes; `--yes`, which
// answers a question, never answers it, and neither does another name; once the name is typed, those folders go and
// nothing beside them.
func TestAnEraseAsksByNameListsWhatGoesAndYesAloneNeverErases(t *testing.T) {
	e := storage.Extension()
	root := laid(t, npmHome)
	before := sums(t, root)
	here := extensiontest.NewMachine(mac, e).Homed(root)
	for _, asked := range []struct {
		args []string
		says string
	}{
		{[]string{"storage", "erase", mac, "npm"}, "confirmation.name-needed: what npm keeps in the home, which nothing rebuilds: .npm"},
		{[]string{"storage", "erase", mac, "npm", "--yes"}, "command.bad-usage: spwn storage erase <machine> <plugin> [--confirm <plugin>]"},
		{[]string{"storage", "erase", mac, "npm", "--confirm", "bun"}, "confirmation.mismatch"},
	} {
		exit, answered, refused := here.Command(asked.args...)
		if exit == 0 || answered != "" || !strings.Contains(refused, asked.says) {
			t.Errorf("%q: exit %d, answered %q, refused %q, want a refusal that says %q", asked.args, exit, answered, refused, asked.says)
		}
		if after := sums(t, root); !maps.Equal(after, before) {
			t.Fatalf("%q changed the home: %v", asked.args, slices.Sorted(maps.Keys(after)))
		}
	}
	if exit, _, refused := here.Command("storage", "erase", mac, "npm", "--confirm", "npm"); exit != 0 {
		t.Fatalf("the erase typed by name refused: %s", refused)
	}
	if after := sums(t, root); !maps.Equal(after, map[string][32]byte{".npmrc": before[".npmrc"]}) {
		t.Errorf("the erase left %v, want the owner's .npmrc alone", slices.Sorted(maps.Keys(after)))
	}
}

// invariant: a folder of the table that is a link out of the home refuses the erase, and what the link leads to keeps
// every file, as does the home.
func TestAnEraseFollowsNoLinkOutOfItsFolder(t *testing.T) {
	outside := laid(t, map[string]string{"_cacache/index": "elsewhere"})
	kept := sums(t, outside)
	root := laid(t, map[string]string{".npmrc": "registry=https://registry.npmjs.org/\n", ".bun/install/cache/a": "a"})
	if err := os.Symlink(outside, filepath.Join(root, ".npm")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(root, ".bun/install/cache/out")); err != nil {
		t.Fatal(err)
	}
	home := sums(t, root)
	if exit, _, refused := extensiontest.NewMachine(mac, storage.Extension()).Homed(root).Command("storage", "erase", mac, "npm", "--confirm", "npm"); exit == 0 || !strings.HasPrefix(refused, "storage.linked: .npm") {
		t.Errorf("an erase through a link: exit %d, refused %q, want storage.linked", exit, refused)
	}
	if !maps.Equal(sums(t, outside), kept) || !maps.Equal(sums(t, root), home) {
		t.Fatal("an erase through a link changed a file")
	}
	if exit, _, refused := extensiontest.NewMachine(mac, storage.Extension()).Homed(root).Command("storage", "erase", mac, "bun", "--confirm", "bun"); exit != 0 {
		t.Fatalf("an erase of a folder holding a link refused: %s", refused)
	}
	if !maps.Equal(sums(t, outside), kept) {
		t.Error("an erase of a folder holding a link erased what the link leads to")
	}
}

// invariant: before the swap, nothing of the released Spwn's tree is erased: every plugin's erase, run on a home
// seeded with that tree, leaves it byte for byte what it was.
func TestNothingOfTheReleasedTreeIsErasedBeforeTheSwap(t *testing.T) {
	e := storage.Extension()
	root := laid(t, released.Tree)
	before := sums(t, root)
	for _, kept := range contract.Keeps {
		if exit, _, refused := extensiontest.NewMachine(mac, e).Homed(root).Command("storage", "erase", mac, kept.Plugin, "--confirm", kept.Plugin); exit != 0 {
			t.Errorf("the erase of %s refused: %s", kept.Plugin, refused)
		}
	}
	after := sums(t, root)
	for name, sum := range before {
		if after[name] != sum {
			t.Errorf("%s of the released tree changed or went", name)
		}
	}
}
