package specs_test

import (
	"crypto/sha256"
	"errors"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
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
		{[]string{"storage", "erase", "--on", mac, "npm"}, "confirmation.name-needed: what npm keeps in the home, which nothing rebuilds: .npm"},
		{[]string{"storage", "erase", "--on", mac, "npm", "--yes"}, "command.bad-usage: spwn storage erase <plugin> [--on <machine>] [--confirm <plugin>]"},
		{[]string{"storage", "erase", "--on", mac, "npm", "--confirm", "bun"}, "confirmation.mismatch"},
	} {
		exit, answered, refused := here.Command(asked.args...)
		if exit == 0 || answered != "" || !strings.Contains(refused, asked.says) {
			t.Errorf("%q: exit %d, answered %q, refused %q, want a refusal that says %q", asked.args, exit, answered, refused, asked.says)
		}
		if after := sums(t, root); !maps.Equal(after, before) {
			t.Fatalf("%q changed the home: %v", asked.args, slices.Sorted(maps.Keys(after)))
		}
	}
	if exit, _, refused := here.Command("storage", "erase", "--on", mac, "npm", "--confirm", "npm"); exit != 0 {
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
	if exit, _, refused := extensiontest.NewMachine(mac, storage.Extension()).Homed(root).Command("storage", "erase", "--on", mac, "npm", "--confirm", "npm"); exit == 0 || !strings.HasPrefix(refused, "storage.linked: .npm") {
		t.Errorf("an erase through a link: exit %d, refused %q, want storage.linked", exit, refused)
	}
	if !maps.Equal(sums(t, outside), kept) || !maps.Equal(sums(t, root), home) {
		t.Fatal("an erase through a link changed a file")
	}
	if exit, _, refused := extensiontest.NewMachine(mac, storage.Extension()).Homed(root).Command("storage", "erase", "--on", mac, "bun", "--confirm", "bun"); exit != 0 {
		t.Fatalf("an erase of a folder holding a link refused: %s", refused)
	}
	if !maps.Equal(sums(t, outside), kept) {
		t.Error("an erase of a folder holding a link erased what the link leads to")
	}
}

// invariant: before the swap, nothing of the released Spwn's tree is erased or moved: every plugin's erase, and every
// plugin's move, run on a home seeded with that tree, leave it byte for byte what it was.
func TestNothingOfTheReleasedTreeIsErasedOrMovedBeforeTheSwap(t *testing.T) {
	e := storage.Extension()
	root := laid(t, released.Tree)
	before := sums(t, root)
	for _, kept := range contract.Keeps {
		if exit, _, refused := extensiontest.NewMachine(mac, e).Homed(root).Command("storage", "erase", "--on", mac, kept.Plugin, "--confirm", kept.Plugin); exit != 0 {
			t.Errorf("the erase of %s refused: %s", kept.Plugin, refused)
		}
	}
	for _, left := range contract.Leaves {
		if err := os.MkdirAll(filepath.Join(root, left.Folder), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(root, left.Folder, "a"), []byte("a"), 0o600); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(root, left.Settings), []byte(left.Key+"="+filepath.Join(root, ".cache", left.Plugin)+"\n"), 0o600); err != nil {
			t.Fatal(err)
		}
		if exit, _, refused := extensiontest.NewMachine(mac, e).Homed(root).Command("storage", "move", "--on", mac, left.Plugin, "--confirm", left.Plugin); exit != 0 {
			t.Errorf("the move of %s refused: %s", left.Plugin, refused)
		}
	}
	after := sums(t, root)
	for name, sum := range before {
		if after[name] != sum {
			t.Errorf("%s of the released tree changed or went", name)
		}
	}
}

// invariant: settings that set the place of a move inside a folder of the released Spwn's tree refuse the move before
// anything lands, wherever in that tree they point, and the tree keeps every file and gains none.
func TestAMoveNeverLandsInTheReleasedTree(t *testing.T) {
	e := storage.Extension()
	places := map[string]bool{}
	for name := range released.Tree {
		folder := filepath.Dir(name)
		if slices.Contains(strings.Split(folder, "/"), released.Leaf) {
			places[filepath.Join(folder, "npm")] = true
		}
	}
	for place := range places {
		for _, whole := range []bool{true, false} {
			refusedAMoveTo(t, e, place, whole)
		}
	}
}

// value: a move of npm's folder, in a home seeded with the released tree, to a place its settings set by a whole path
// or by one under `~/`, which must refuse with the tree whole.
func refusedAMoveTo(t *testing.T, e extension.Extension, place string, whole bool) {
	t.Helper()
	root := laid(t, released.Tree)
	before := sums(t, root)
	settings, want := "cache=~/"+place+"\n", "storage.not-moved: .npm: extension.claimed: "
	if whole {
		settings, want = "cache="+filepath.Join(root, place)+"\n", "storage.unsaid: npm: .npmrc sets cache: extension.claimed: "+place
	}
	cache := strings.TrimSpace(settings)
	if err := os.WriteFile(filepath.Join(root, ".npmrc"), []byte(settings), 0o600); err != nil {
		t.Fatal(err)
	}
	for name, data := range npmHome {
		if name == ".npmrc" {
			continue
		}
		if err := os.MkdirAll(filepath.Join(root, filepath.Dir(name)), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(root, name), []byte(data), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	exit, _, refused := extensiontest.NewMachine(mac, e).Homed(root).Command("storage", "move", "--on", mac, "npm", "--confirm", "npm")
	if exit == 0 || !strings.HasPrefix(refused, want) {
		t.Errorf("a move to %s: exit %d, refused %q, want %q", cache, exit, refused, want)
	}
	after := sums(t, root)
	for name, sum := range before {
		if after[name] != sum {
			t.Errorf("a move to %s changed or took %s", cache, name)
		}
	}
	for name := range after {
		if _, laid := npmHome[name]; !laid && before[name] != after[name] {
			t.Errorf("a move to %s left %s", cache, name)
		}
	}
	if _, err := os.Lstat(filepath.Join(root, place)); !os.IsNotExist(err) {
		t.Errorf("a move to %s made it: %v", cache, err)
	}
}

// invariant: a move lands every file of the folder at the place its tool says, each with its bytes, and leaves
// nothing of it behind; a file of the owner's beside it is not touched.
func TestAMoveLandsEveryFileWithItsBytesAndLeavesNothingBehind(t *testing.T) {
	root := laid(t, settled(t, npmHome))
	before := sums(t, root)
	if exit, _, refused := extensiontest.NewMachine(mac, storage.Extension()).Homed(root).Command("storage", "move", "--on", mac, "npm", "--confirm", "npm"); exit != 0 {
		t.Fatalf("the move refused: %s", refused)
	}
	want := map[string][32]byte{".npmrc": before[".npmrc"]}
	for name, sum := range before {
		if moved, found := strings.CutPrefix(name, ".npm/"); found {
			want[npmNow+"/"+moved] = sum
		}
	}
	if after := sums(t, root); !maps.Equal(after, want) {
		t.Errorf("the move left %v, want %v", slices.Sorted(maps.Keys(after)), slices.Sorted(maps.Keys(want)))
	}
	if _, err := os.Lstat(filepath.Join(root, ".npm")); !os.IsNotExist(err) {
		t.Errorf("the folder moved is still there: %v", err)
	}
}

// invariant: a move whose disk fails midway, or whose tool's settings set a place outside the home, the home itself,
// a place that climbs out of it or a place that is no whole path, leaves the home byte for byte what it was: the
// folder the plugin left stays whole where it was. Every other value the settings may hold is read by the domain's
// own proof, `settings_test.go`.
func TestAMoveThatCannotLandLeavesTheFolderWhole(t *testing.T) {
	e := storage.Extension()
	unsaid := "storage.unsaid: npm: .npmrc sets cache to no path below the home"
	for _, c := range []struct {
		does   string
		failed bool
		cache  func(root string) string
		says   string
	}{
		{"the disk fails", true, func(root string) string { return filepath.Join(root, npmNow) }, "storage.not-moved: .npm: the disk is gone"},
		{"the settings set a place outside the home", false, func(string) string { return filepath.Join(t.TempDir(), "npm") }, unsaid},
		{"the settings set the home itself", false, func(root string) string { return root }, unsaid},
		{"the settings set a whole path that climbs out", false, func(root string) string { return root + "/.cache/../../npm" }, unsaid},
		{"the settings set a path that is not whole", false, func(string) string { return npmNow }, unsaid},
		{"the settings set a place inside the folder it left", false, func(root string) string { return filepath.Join(root, ".npm", "_cacache") }, "storage.not-misplaced: .npm: npm keeps it there"},
		{"the settings set no place", false, nil, "storage.not-misplaced: .npm: npm keeps it there"},
	} {
		files := npmHome
		root := laid(t, files)
		if c.cache != nil {
			files = set(npmHome, c.cache(root))
			if err := os.WriteFile(filepath.Join(root, ".npmrc"), []byte(files[".npmrc"]), 0o600); err != nil {
				t.Fatal(err)
			}
		}
		before := sums(t, root)
		here := extensiontest.NewMachine(mac, e).Homed(root)
		if c.failed {
			here = extensiontest.NewMachine(mac, e).HomedFailing(root, errors.New("the disk is gone"))
		}
		if exit, _, refused := here.Command("storage", "move", "--on", mac, "npm", "--confirm", "npm"); exit == 0 || refused != c.says {
			t.Errorf("%s: exit %d, refused %q, want %q", c.does, exit, refused, c.says)
		}
		if after := sums(t, root); !maps.Equal(after, before) {
			t.Errorf("%s changed the home: %v", c.does, slices.Sorted(maps.Keys(after)))
		}
	}
}

// invariant: a link on the way to the place a tool keeps its folder refuses the move before anything is copied, and
// neither the home nor what the link leads to changes.
func TestAMoveFollowsNoLinkToWhereItLands(t *testing.T) {
	outside := laid(t, map[string]string{"kept": "elsewhere"})
	kept := sums(t, outside)
	root := laid(t, settled(t, npmHome))
	if err := os.Symlink(outside, filepath.Join(root, ".cache")); err != nil {
		t.Fatal(err)
	}
	home := sums(t, root)
	if exit, _, refused := extensiontest.NewMachine(mac, storage.Extension()).Homed(root).Command("storage", "move", "--on", mac, "npm", "--confirm", "npm"); exit == 0 || !strings.HasPrefix(refused, "storage.linked: .cache/npm") {
		t.Errorf("a move onto a link: exit %d, refused %q, want storage.linked", exit, refused)
	}
	if !maps.Equal(sums(t, outside), kept) || !maps.Equal(sums(t, root), home) {
		t.Fatal("a move onto a link changed a file")
	}
}

// invariant: settings that are a link out of the home are never read, and the move refuses with every file as it was.
func TestAMoveReadsNoSettingsThroughALink(t *testing.T) {
	outside := laid(t, map[string]string{"npmrc": settled(t, nil)[".npmrc"]})
	files := maps.Clone(npmHome)
	delete(files, ".npmrc")
	root := laid(t, files)
	if err := os.Symlink(filepath.Join(outside, "npmrc"), filepath.Join(root, ".npmrc")); err != nil {
		t.Fatal(err)
	}
	home := sums(t, root)
	if exit, _, refused := extensiontest.NewMachine(mac, storage.Extension()).Homed(root).Command("storage", "move", "--on", mac, "npm", "--confirm", "npm"); exit == 0 || !strings.HasPrefix(refused, "storage.unsaid: npm: .npmrc: ") {
		t.Errorf("settings through a link: exit %d, refused %q, want storage.unsaid", exit, refused)
	}
	if !maps.Equal(sums(t, root), home) {
		t.Fatal("a move with settings through a link changed a file")
	}
}
