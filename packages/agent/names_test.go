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
		filepath.Join(home, "keep"):                  "the user's own\n",
		filepath.Join(spwnHome, "config.yaml"):       "kept: true\n",
		filepath.Join(spwnHome, "skills", "keep.md"): "# keep\n",
		filepath.Join(root, "spwn.yaml"):             "name: site\n",
		filepath.Join(root, "skills", "keep.md"):     "# keep\n",
		filepath.Join(root, "agent.yaml"):            "description: not an agent\n",
		filepath.Join(spwnHome, "agent.yaml"):        "description: not an agent\n",
		filepath.Join(root, "journal", "keep.md"):    "# kept\n",
		filepath.Join(out, "keep"):                   "kept\n",
	} {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	was, folders := platform.ProjectRoot(), platform.ProjectFolders()
	platform.SetProject("", platform.Folders{})
	if inProject {
		platform.SetProject(root, platform.Folders{})
	}
	t.Cleanup(func() { platform.SetProject(was, folders) })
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
		if d.Type()&fs.ModeSymlink != 0 {
			to, err := os.Readlink(path)
			held[path] = "link:" + to
			return err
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

type nameVerb func(n namedTree, name string) error

func nameVerbs() map[string]nameVerb {
	return map[string]nameVerb{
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
		"a trailing separator":  "neo/",
	}
	for where, inProject := range map[string]bool{"in a project": true, "outside a project": false} {
		for said, name := range names {
			for called, act := range nameVerbs() {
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
		for called, act := range nameVerbs() {
			t.Run(where+"/"+called, func(t *testing.T) {
				n := treeOfNames(t, inProject)
				before := n.held(t)
				name := filepath.Join(n.base, "a", "b", "c", "home")
				if err := act(n, name); !errors.Is(err, platform.ErrNotOneName) {
					t.Errorf("%s(%q) = %v; want the refusal of a name that is not one name", called, name, err)
				}
				if after := n.held(t); !maps.Equal(before, after) {
					t.Errorf("%s of an absolute name changed the tree:\nbefore %v\nafter  %v", called, slicesOf(before), slicesOf(after))
				}
			})
		}
	}
}

func TestANameOfOneComponentStaysInTheAgentsFolder(t *testing.T) {
	names := map[string]string{
		"a long name":             strings.Repeat("n", 200),
		"one dot leaders":         "․․",
		"a two dot leader":        "‥",
		"fullwidth dots":          "．．",
		"a division slash":        "neo∕skills",
		"a fullwidth solidus":     "..／skills",
		"a fullwidth colon":       "neo：latest",
		"a fullwidth backslash":   "neo＼skills",
		"dots that are not alone": "...",
	}
	for where, inProject := range map[string]bool{"in a project": true, "outside a project": false} {
		for said, name := range names {
			t.Run(where+"/"+said, func(t *testing.T) {
				n := treeOfNames(t, inProject)
				before := n.held(t)
				dir, err := AgentDir(name)
				if want := filepath.Join(platform.AgentsDir(), name); err != nil || dir != want || filepath.Dir(dir) != platform.AgentsDir() {
					t.Fatalf("AgentDir(%q) = %q, %v; want %q, one folder of the agents'", name, dir, err, want)
				}
				if _, err := InitMind(name); err != nil {
					t.Fatalf("InitMind(%q): %v", name, err)
				}
				made := n.held(t)
				for path := range made {
					if _, was := before[path]; !was && path != dir && !strings.HasPrefix(path, dir+string(filepath.Separator)) && path != platform.ActivityPath() && path != filepath.Dir(platform.ActivityPath()) {
						t.Errorf("InitMind(%q) wrote %q, outside its folder %q", name, path, dir)
					}
				}
				if _, ok := made[dir]; !ok {
					t.Fatalf("InitMind(%q) made no folder at %q", name, dir)
				}
				if err := DeleteAgent(name); err != nil {
					t.Fatalf("DeleteAgent(%q): %v", name, err)
				}
				if after := besideTheLog(n.held(t)); !maps.Equal(besideTheLog(before), after) {
					t.Errorf("deleting %q left the tree changed:\nbefore %v\nafter  %v", name, slicesOf(before), slicesOf(after))
				}
			})
		}
	}
}

func TestAFolderWhoseNameIsRefusedIsListedAndReachedByNoName(t *testing.T) {
	for where, inProject := range map[string]bool{"in a project": true, "outside a project": false} {
		t.Run(where, func(t *testing.T) {
			n := treeOfNames(t, inProject)
			for _, name := range []string{"a:b", `a\b`} {
				path := filepath.Join(platform.AgentsDir(), name, "agent.yaml")
				if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
					t.Skipf("this filesystem holds no folder named %q: %v", name, err)
				}
				if err := os.WriteFile(path, []byte("description: made by hand\n"), 0o644); err != nil {
					t.Fatal(err)
				}
			}
			before := n.held(t)
			listed, err := ListAgents()
			if err != nil {
				t.Fatal(err)
			}
			refused := map[string]string{}
			for _, info := range listed {
				refused[info.Name] = info.Refused
			}
			if len(listed) != 3 || refused["neo"] != "" || refused["a:b"] == "" || refused[`a\b`] == "" {
				t.Errorf("ListAgents = %v; want neo, and the two folders each with why it is refused", refused)
			}
			for _, name := range []string{"a:b", `a\b`} {
				for called, act := range nameVerbs() {
					if err := act(n, name); !errors.Is(err, platform.ErrNotOneName) {
						t.Errorf("%s(%q) = %v; want the refusal of a name that is not one name", called, name, err)
					}
				}
			}
			if after := n.held(t); !maps.Equal(before, after) {
				t.Errorf("a refused name changed the tree:\nbefore %v\nafter  %v", slicesOf(before), slicesOf(after))
			}
		})
	}
}

func TestDeletingAnAgentWhoseFolderIsALinkLeavesWhatItLinksTo(t *testing.T) {
	for where, inProject := range map[string]bool{"in a project": true, "outside a project": false} {
		t.Run(where, func(t *testing.T) {
			n := treeOfNames(t, inProject)
			target := filepath.Join(n.base, "a", "b", "c", "elsewhere")
			for path, body := range map[string]string{
				filepath.Join(target, "agent.yaml"):           "description: kept elsewhere\n",
				filepath.Join(target, "playbooks", "keep.md"): "# kept\n",
			} {
				if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
					t.Fatal(err)
				}
				if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
					t.Fatal(err)
				}
			}
			before := besideTheLog(n.held(t))
			link := filepath.Join(platform.AgentsDir(), "linked")
			if err := os.Symlink(target, link); err != nil {
				t.Fatal(err)
			}
			if err := DeleteAgent("linked"); err != nil {
				t.Fatalf("DeleteAgent: %v", err)
			}
			if _, err := os.Lstat(link); !os.IsNotExist(err) {
				t.Errorf("the link is still there: %v", err)
			}
			if after := besideTheLog(n.held(t)); !maps.Equal(before, after) {
				t.Errorf("deleting a linked agent changed what it links to:\nbefore %v\nafter  %v", slicesOf(before), slicesOf(after))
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

func TestAnArchiveWhoseNameIsTakenIsRefusedAndWhatHoldsTheNameIsLeftAsItIs(t *testing.T) {
	for where, inProject := range map[string]bool{"in a project": true, "outside a project": false} {
		t.Run(where, func(t *testing.T) {
			n := treeOfNames(t, inProject)
			refused := func(name string) {
				t.Helper()
				archive, err := ExportMind(name, n.out, nil)
				if !errors.Is(err, ErrArchiveExists) || archive != "" || !strings.Contains(err.Error(), name+".tar.gz is already there") {
					t.Errorf("ExportMind(%q) = %q, %v; want the refusal of a name already there", name, archive, err)
				}
			}

			first, err := os.ReadFile(n.archive)
			if err != nil || len(first) == 0 {
				t.Fatalf("the first archive: %d bytes, %v", len(first), err)
			}
			if err := os.WriteFile(filepath.Join(platform.AgentsDir(), "neo", "playbooks", "later.md"), []byte("# later\n"), 0o644); err != nil {
				t.Fatal(err)
			}
			refused("neo")
			if again, err := os.ReadFile(n.archive); err != nil || string(again) != string(first) {
				t.Errorf("the archive already there was rewritten: %d bytes, %v; it held %d", len(again), err, len(first))
			}

			for _, name := range []string{"trinity", "morpheus"} {
				if _, err := InitMind(name); err != nil {
					t.Fatal(err)
				}
			}
			kept, nowhere := filepath.Join(n.out, "keep"), filepath.Join(n.out, "nowhere")
			if err := os.Symlink(kept, filepath.Join(n.out, "trinity.tar.gz")); err != nil {
				t.Fatal(err)
			}
			before := besideTheLog(n.held(t))
			refused("trinity")
			if body, err := os.ReadFile(kept); err != nil || string(body) != "kept\n" {
				t.Errorf("the file a link at the archive's name points to = %q, %v; want it as it was", body, err)
			}
			if after := besideTheLog(n.held(t)); !maps.Equal(before, after) {
				t.Errorf("a refused export changed the tree:\nbefore %v\nafter  %v", slicesOf(before), slicesOf(after))
			}

			dangling := filepath.Join(n.out, "morpheus.tar.gz")
			if err := os.Symlink(nowhere, dangling); err != nil {
				t.Fatal(err)
			}
			refused("morpheus")
			if _, err := os.Lstat(nowhere); !os.IsNotExist(err) {
				t.Errorf("a dangling link at the archive's name was written through: %v", err)
			}
			if to, err := os.Readlink(dangling); err != nil || to != nowhere {
				t.Errorf("the dangling link = %q, %v; want it left as the link it was", to, err)
			}
		})
	}
}

func TestAnImportOntoANameAlreadyThereIsRefusedAndTheTreeIsLeftAsItIs(t *testing.T) {
	for where, inProject := range map[string]bool{"in a project": true, "outside a project": false} {
		t.Run(where, func(t *testing.T) {
			n := treeOfNames(t, inProject)
			agents := platform.AgentsDir()
			for path, body := range map[string]string{
				filepath.Join(agents, "neo", platform.SoulFileName):   "the owner's own, written since\n",
				filepath.Join(agents, "neo", "playbooks", "later.md"): "# later\n",
				filepath.Join(agents, "trinity"):                      "a file at an agent's name\n",
			} {
				if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
					t.Fatal(err)
				}
			}
			nowhere := filepath.Join(n.out, "nowhere")
			for name, target := range map[string]string{"morpheus": filepath.Join(n.out), "smith": nowhere} {
				if err := os.Symlink(target, filepath.Join(agents, name)); err != nil {
					t.Fatal(err)
				}
			}
			before := besideTheLog(n.held(t))
			for _, name := range []string{"neo", "trinity", "morpheus", "smith"} {
				if err := ImportMind(name, n.archive); err == nil || strings.Contains(err.Error(), "archive") {
					t.Errorf("ImportMind(%q) = %v; want the name refused, and not as the archive's fault", name, err)
				}
			}
			if after := besideTheLog(n.held(t)); !maps.Equal(before, after) {
				t.Errorf("a refused import changed the tree:\nbefore %v\nafter  %v", slicesOf(before), slicesOf(after))
			}
			if _, err := os.Lstat(nowhere); !os.IsNotExist(err) {
				t.Errorf("a dangling link at the agent's name was written through: %v", err)
			}
			for name, target := range map[string]string{"morpheus": n.out, "smith": nowhere} {
				if to, err := os.Readlink(filepath.Join(agents, name)); err != nil || to != target {
					t.Errorf("the link at %s = %q, %v; want it left as the link it was", name, to, err)
				}
			}
		})
	}
}

func besideTheLog(held map[string]string) map[string]string {
	out := maps.Clone(held)
	delete(out, platform.ActivityPath())
	delete(out, filepath.Dir(platform.ActivityPath()))
	return out
}

func slicesOf(held map[string]string) []string {
	out := make([]string, 0, len(held))
	for path, what := range held {
		out = append(out, path+" "+what)
	}
	slices.Sort(out)
	return out
}
