package agent

import (
	"errors"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/packages/platform"
)

func dirOf(t testing.TB, name string) string {
	t.Helper()
	dir, err := AgentDir(name)
	if err != nil {
		t.Fatalf("AgentDir(%q): %v", name, err)
	}
	return dir
}

func manifestOf(t testing.TB, name string) string {
	t.Helper()
	path, err := ManifestPath(name)
	if err != nil {
		t.Fatalf("ManifestPath(%q): %v", name, err)
	}
	return path
}

type namedTree struct {
	base, out, archive string
}

func treeOfNames(t *testing.T, inProject bool) namedTree {
	t.Helper()
	base := t.TempDir()
	// invariant: every folder a name of this table could reach, even with
	// the guard gone, is under the test's own temporary folder.
	if !strings.HasPrefix(base, os.TempDir()) || base == os.TempDir() {
		t.Fatalf("the tree is at %q, not under the temporary folder %q", base, os.TempDir())
	}
	deep := filepath.Join(base, "a", "b", "c")
	home, spwnHome, root, out := filepath.Join(deep, "home"), filepath.Join(deep, "spwn-home"), filepath.Join(deep, "site"), filepath.Join(deep, "out")
	t.Setenv("HOME", home)
	t.Setenv("SPWN_HOME", spwnHome)
	for path, body := range map[string]string{
		filepath.Join(home, "keep"):                       "the user's own\n",
		filepath.Join(spwnHome, "config.yaml"):            "kept: true\n",
		filepath.Join(spwnHome, "skills", "keep.md"):      "# keep\n",
		filepath.Join(root, "spwn.yaml"):                  "name: site\n",
		filepath.Join(root, "spwn", "skills", "keep.md"):  "# keep\n",
		filepath.Join(root, "spwn", "agent.yaml"):         "description: not an agent\n",
		filepath.Join(spwnHome, "agent.yaml"):             "description: not an agent\n",
		filepath.Join(root, "spwn", "journal", "keep.md"): "# kept\n",
		filepath.Join(out, "keep"):                        "kept\n",
	} {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	was := platform.ProjectRoot()
	platform.SetProjectRoot("")
	if inProject {
		platform.SetProjectRoot(root)
	}
	t.Cleanup(func() { platform.SetProjectRoot(was) })
	if under := platform.AgentsDir(); !strings.HasPrefix(under, deep+string(filepath.Separator)) {
		t.Fatalf("the agents are at %q, not under %q", under, deep)
	}
	if _, err := InitMind("neo"); err != nil {
		t.Fatal(err)
	}
	archive, err := ExportMind("neo", out, nil)
	if err != nil {
		t.Fatal(err)
	}
	return namedTree{base: base, out: out, archive: archive}
}

func (n namedTree) held(t *testing.T) map[string]string {
	t.Helper()
	held := map[string]string{}
	err := filepath.WalkDir(n.base, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			held[path] = "folder"
			return nil
		}
		body, err := os.ReadFile(path)
		held[path] = "file:" + string(body)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return held
}

func TestANameThatIsNotOneNameReachesNoFolder(t *testing.T) {
	names := map[string]string{
		"the folder above":      "..",
		"the folder two above":  "../..",
		"a sibling folder":      "../skills",
		"a folder below":        "a/b",
		"a backslash":           `a\b`,
		"the agents folder":     ".",
		"no name":               "",
		"a name with a NUL":     "ne\x00o",
		"a name with a colon":   "neo:latest",
		"a climb after a name":  "neo/../../skills",
		"an agent, then a file": "neo/agent.yaml",
	}
	type verb func(n namedTree, name string) error
	verbs := map[string]verb{
		"AgentDir":     func(_ namedTree, name string) error { _, err := AgentDir(name); return err },
		"InitMind":     func(_ namedTree, name string) error { _, err := InitMind(name); return err },
		"ValidateMind": func(_ namedTree, name string) error { return ValidateMind(name) },
		"InspectAgent": func(_ namedTree, name string) error { _, err := InspectAgent(name); return err },
		"DeleteAgent":  func(_ namedTree, name string) error { return DeleteAgent(name) },
		"ExportMind":   func(n namedTree, name string) error { _, err := ExportMind(name, n.out, nil); return err },
		"ImportMind":   func(n namedTree, name string) error { return ImportMind(name, n.archive) },
		"Dream":        func(_ namedTree, name string) error { _, err := Dream(name); return err },
		"Reflect":      func(_ namedTree, name string) error { _, err := Reflect(name); return err },
		"Sleep":        func(_ namedTree, name string) error { _, err := Sleep(name); return err },
		"Fork from":    func(_ namedTree, name string) error { _, err := Fork(name, "trinity", nil); return err },
		"Fork to":      func(_ namedTree, name string) error { _, err := Fork("neo", name, nil); return err },
		"ManifestPath": func(_ namedTree, name string) error { _, err := ManifestPath(name); return err },
		"LoadManifest": func(_ namedTree, name string) error { _, err := LoadManifest(name); return err },
		"SaveManifest": func(_ namedTree, name string) error {
			return SaveManifest(name, &Manifest{Description: "written through"})
		},
		"AddDependency":    func(_ namedTree, name string) error { return AddDependency(name, "spwn:git") },
		"RemoveDependency": func(_ namedTree, name string) error { return RemoveDependency(name, "spwn:git") },
	}
	for where, inProject := range map[string]bool{"in a project": true, "outside a project": false} {
		for said, name := range names {
			for called, act := range verbs {
				t.Run(where+"/"+said+"/"+called, func(t *testing.T) {
					n := treeOfNames(t, inProject)
					before := n.held(t)
					err := act(n, name)
					if !errors.Is(err, platform.ErrNotOneName) {
						t.Errorf("%s(%q) = %v; want the refusal of a name that is not one name", called, name, err)
					}
					if after := n.held(t); !maps.Equal(before, after) {
						t.Errorf("%s(%q) changed the tree:\nbefore %v\nafter  %v", called, name, slicesOf(before), slicesOf(after))
					}
				})
			}
		}
	}
}

func TestAnAbsoluteNameReachesNoFolder(t *testing.T) {
	for where, inProject := range map[string]bool{"in a project": true, "outside a project": false} {
		t.Run(where, func(t *testing.T) {
			n := treeOfNames(t, inProject)
			before := n.held(t)
			name := filepath.Join(n.base, "a", "b", "c", "home")
			if err := DeleteAgent(name); !errors.Is(err, platform.ErrNotOneName) {
				t.Errorf("DeleteAgent(%q) = %v; want the refusal of a name that is not one name", name, err)
			}
			if _, err := ExportMind(name, n.out, nil); !errors.Is(err, platform.ErrNotOneName) {
				t.Errorf("ExportMind(%q) = %v; want the refusal of a name that is not one name", name, err)
			}
			if after := n.held(t); !maps.Equal(before, after) {
				t.Errorf("an absolute name changed the tree:\nbefore %v\nafter  %v", slicesOf(before), slicesOf(after))
			}
		})
	}
}

func TestAnAgentOfOneNameIsStillDeletedAndExported(t *testing.T) {
	for where, inProject := range map[string]bool{"in a project": true, "outside a project": false} {
		t.Run(where, func(t *testing.T) {
			n := treeOfNames(t, inProject)
			if _, err := InitMind("Neo_2.old"); err != nil {
				t.Fatalf("InitMind: %v", err)
			}
			archive, err := ExportMind("Neo_2.old", n.out, nil)
			if err != nil || archive != filepath.Join(n.out, "Neo_2.old.tar.gz") {
				t.Fatalf("ExportMind = %q, %v; want its archive in the folder", archive, err)
			}
			dir := dirOf(t, "Neo_2.old")
			if err := DeleteAgent("Neo_2.old"); err != nil {
				t.Fatalf("DeleteAgent: %v", err)
			}
			if _, err := os.Stat(dir); !os.IsNotExist(err) {
				t.Errorf("the agent's folder is still there: %v", err)
			}
			if _, err := os.Stat(dirOf(t, "neo")); err != nil {
				t.Errorf("the other agent went with it: %v", err)
			}
		})
	}
}

func slicesOf(held map[string]string) []string {
	out := make([]string, 0, len(held))
	for path, what := range held {
		out = append(out, path+" "+what)
	}
	slices.Sort(out)
	return out
}
