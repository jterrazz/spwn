package specs_test

import (
	"crypto/sha256"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"
)

const list = "apps/spwn/extensions.go"

// value: what a copy of the tree is made of: the module, and the folders that hold its code and its laws.
var copied = []string{"go.mod", "go.sum", "product.yaml", "core", "extensions", "primitives", "ui", "store", "apps/zone.yaml", "apps/README.md", "apps/spwn", "specs/architecture"}

func listed(t *testing.T) []string {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join(root, list))
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, line := range strings.Split(string(raw), "\n") {
		if name, found := strings.CutSuffix(strings.TrimSpace(line), ".Extension(),"); found {
			names = append(names, name)
		}
	}
	return names
}

// value: whether an extension is written: an outline holds nothing that runs, so it is deleted with all of them at
// once and not alone.
func living(t *testing.T, name string) bool {
	t.Helper()
	manifest, err := os.ReadFile(filepath.Join(root, "extensions", name, "extension.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	return strings.Contains(string(manifest), "\nstatus: living\n")
}

func clone(t *testing.T) string {
	t.Helper()
	tree := t.TempDir()
	for _, name := range copied {
		from, to := filepath.Join(root, name), filepath.Join(tree, name)
		info, err := os.Stat(from)
		switch {
		case err != nil:
			continue
		case info.IsDir():
			err = filepath.WalkDir(from, func(name string, entry fs.DirEntry, err error) error {
				relative, _ := filepath.Rel(from, name)
				switch {
				case err != nil:
					return err
				case entry.Name() == "node_modules" || entry.Name() == "dist":
					return fs.SkipDir
				case entry.IsDir():
					return os.MkdirAll(filepath.Join(to, relative), 0o755)
				}
				raw, err := os.ReadFile(name)
				if err != nil {
					return err
				}
				return os.WriteFile(filepath.Join(to, relative), raw, 0o644)
			})
		default:
			var raw []byte
			if err = os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
				break
			}
			if raw, err = os.ReadFile(from); err == nil {
				err = os.WriteFile(to, raw, 0o644)
			}
		}
		if err != nil {
			t.Fatal(err)
		}
	}
	return tree
}

// value: every file written by hand that the deletion of an extension may not touch: the core, the primitives, what
// surfaces are drawn with, and the hosts of the program, the list of extensions and what is generated excepted.
func handwritten(t *testing.T, tree string) map[string][sha256.Size]byte {
	t.Helper()
	sums := map[string][sha256.Size]byte{}
	for _, folder := range []string{"core", "primitives", "ui", "apps/spwn"} {
		err := filepath.WalkDir(filepath.Join(tree, folder), func(name string, entry fs.DirEntry, err error) error {
			relative, _ := filepath.Rel(tree, name)
			if err != nil || entry.IsDir() || relative == list || strings.Contains(relative, ".generated.") || entry.Name() == "SKILL.md" || relative == "core/extension/api.txt" {
				return err
			}
			raw, err := os.ReadFile(name)
			sums[relative] = sha256.Sum256(raw)
			return err
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	return sums
}

func in(t *testing.T, tree string, words ...string) (string, error) {
	t.Helper()
	command := exec.Command(words[0], words[1:]...)
	command.Dir, command.Env = tree, append(os.Environ(), "GOWORK=off", "GOFLAGS=-mod=mod")
	out, err := command.CombinedOutput()
	return string(out), err
}

// value: the deletion of an extension, as a person does it: its folder, and the lines of the list that say its name,
// which in Go are its line and the import that line needs.
func remove(t *testing.T, tree, name string) {
	t.Helper()
	if err := os.RemoveAll(filepath.Join(tree, "extensions", name)); err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(filepath.Join(tree, list))
	if err != nil {
		t.Fatal(err)
	}
	kept := slices.DeleteFunc(strings.Split(string(raw), "\n"), func(line string) bool {
		return strings.Contains(line, `extensions/`+name+`"`) || strings.TrimSpace(line) == name+".Extension(),"
	})
	if err := os.WriteFile(filepath.Join(tree, list), []byte(strings.Join(kept, "\n")), 0o644); err != nil {
		t.Fatal(err)
	}
}

// invariant: the deletion test, for every extension the program lists and for all of them at once: with its folder
// and its line gone, what is generated is written again, the program builds, the proofs of the core and of the
// primitives pass, and no file written by hand in the core, the primitives, ui or the hosts has changed by a byte.
func TestEveryExtensionCanBeDeleted(t *testing.T) {
	if testing.Short() {
		t.Skip("copies the tree and builds it once per extension")
	}
	names := listed(t)
	if len(names) < 3 {
		t.Fatalf("the program lists %v: the list is not read", names)
	}
	cases := map[string][]string{"all of them": names}
	for _, name := range names {
		if living(t, name) {
			cases[name] = []string{name}
		}
	}
	if len(cases) < 3 {
		t.Fatalf("of %v, fewer than two are living: the manifests are not read", names)
	}
	for title, gone := range cases {
		t.Run(title, func(t *testing.T) {
			t.Parallel()
			tree := clone(t)
			before := handwritten(t, tree)
			for _, name := range gone {
				remove(t, tree, name)
			}
			for _, step := range [][]string{
				{"go", "test", "-count=1", "-run", "TestWhatIsGeneratedIsFresh", "./specs/architecture/skeleton", "-update"},
				{"go", "build", "-o", filepath.Join(t.TempDir(), "spwn"), "./apps/spwn/cli"},
				{"go", "vet", "./core/...", "./primitives/...", "./apps/spwn/..."},
				{"go", "test", "-count=1", "./core/...", "./primitives/..."},
			} {
				if out, err := in(t, tree, step...); err != nil {
					t.Fatalf("without %v, `%s` fails: %v\n%s", gone, strings.Join(step, " "), err, out)
				}
			}
			after := handwritten(t, tree)
			for name, sum := range before {
				if changed, kept := after[name]; !kept || changed != sum {
					t.Errorf("without %v, %s changed: the deletion of an extension touches no file written by hand", gone, name)
				}
			}
			for name := range after {
				if _, was := before[name]; !was {
					t.Errorf("without %v, %s appeared", gone, name)
				}
			}
		})
	}
}

const effects = "store/store.go"

var effectLine = regexp.MustCompile(`(?m)^\t(\w+) "spwn\.sh/(store/[a-z-]+/[a-z0-9-]+)"$`)

// invariant: the deletion test, for the effect of every plugin of the store that has one: with its folder and its
// line gone, what is generated is written again, the program builds, the proofs of the core pass, and no file written
// by hand in the core, the primitives, ui or the hosts has changed by a byte.
func TestEveryEffectOfAPluginCanBeDeleted(t *testing.T) {
	if testing.Short() {
		t.Skip("copies the tree and builds it once per effect")
	}
	raw, err := os.ReadFile(filepath.Join(root, effects))
	if err != nil {
		t.Fatal(err)
	}
	found := effectLine.FindAllStringSubmatch(string(raw), -1)
	if len(found) == 0 {
		t.Fatalf("%s lists no effect: the list is not read", effects)
	}
	for _, effect := range found {
		name, folder := effect[1], effect[2]
		t.Run(folder, func(t *testing.T) {
			t.Parallel()
			tree := clone(t)
			before := handwritten(t, tree)
			if err := os.RemoveAll(filepath.Join(tree, folder)); err != nil {
				t.Fatal(err)
			}
			kept := slices.DeleteFunc(strings.Split(string(raw), "\n"), func(line string) bool {
				return strings.Contains(line, folder+`"`) || strings.TrimSpace(line) == name+".Effect(),"
			})
			if err := os.WriteFile(filepath.Join(tree, effects), []byte(strings.Join(kept, "\n")), 0o644); err != nil {
				t.Fatal(err)
			}
			for _, step := range [][]string{
				{"go", "test", "-count=1", "-run", "TestWhatIsGeneratedIsFresh", "./specs/architecture/skeleton", "-update"},
				{"go", "build", "-o", filepath.Join(t.TempDir(), "spwn"), "./apps/spwn/cli"},
				{"go", "vet", "./core/...", "./store/...", "./apps/spwn/..."},
				{"go", "test", "-count=1", "./core/...", "./store/..."},
			} {
				if out, err := in(t, tree, step...); err != nil {
					t.Fatalf("without %s, `%s` fails: %v\n%s", folder, strings.Join(step, " "), err, out)
				}
			}
			after := handwritten(t, tree)
			for name, sum := range before {
				if changed, kept := after[name]; !kept || changed != sum {
					t.Errorf("without %s, %s changed: the deletion of an effect touches no file written by hand", folder, name)
				}
			}
			for name := range after {
				if _, was := before[name]; !was {
					t.Errorf("without %s, %s appeared", folder, name)
				}
			}
		})
	}
}

// invariant: the deletion test of an effect bites: a core that names the effect of a plugin does not build once the
// plugin is gone.
func TestTheDeletionTestRefusesACoreThatNamesAnEffect(t *testing.T) {
	if testing.Short() {
		t.Skip("copies the tree and builds it")
	}
	raw, err := os.ReadFile(filepath.Join(root, effects))
	if err != nil {
		t.Fatal(err)
	}
	found := effectLine.FindStringSubmatch(string(raw))
	if found == nil {
		t.Fatalf("%s lists no effect: the list is not read", effects)
	}
	tree := clone(t)
	naming := "package overview\n\nimport _ \"spwn.sh/" + found[2] + "\"\n"
	if err := os.WriteFile(filepath.Join(tree, "core/machine/overview/naming.go"), []byte(naming), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.RemoveAll(filepath.Join(tree, found[2])); err != nil {
		t.Fatal(err)
	}
	if out, err := in(t, tree, "go", "build", "./core/..."); err == nil {
		t.Errorf("a core that imports %s built without it:\n%s", found[2], out)
	}
}

// invariant: the deletion test bites: a core that names an extension does not build once the extension is gone.
func TestTheDeletionTestRefusesACoreThatNamesAnExtension(t *testing.T) {
	if testing.Short() {
		t.Skip("copies the tree and builds it")
	}
	names := listed(t)
	tree := clone(t)
	naming := "package overview\n\nimport _ \"spwn.sh/extensions/" + names[0] + "\"\n"
	if err := os.WriteFile(filepath.Join(tree, "core/machine/overview/naming.go"), []byte(naming), 0o644); err != nil {
		t.Fatal(err)
	}
	remove(t, tree, names[0])
	if out, err := in(t, tree, "go", "build", "./core/..."); err == nil {
		t.Errorf("a core that imports %s built without it:\n%s", names[0], out)
	}
}
