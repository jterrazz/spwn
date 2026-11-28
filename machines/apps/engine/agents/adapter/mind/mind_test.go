package mind_test

import (
	"errors"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/packages/platform"
	spwnproject "spwn.sh/packages/project"

	"github.com/jterrazz/studio-station/apps/engine/agents"
	"github.com/jterrazz/studio-station/apps/engine/agents/adapter/mind"
	"github.com/jterrazz/studio-station/apps/engine/agents/contract"
	"github.com/jterrazz/studio-station/apps/engine/agents/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
)

// value: the layout of a project as the root module holds it, which the
// project family's adapter words: an adapter's test imports no other
// adapter.
type rootModule struct{}

func (rootModule) Within(root string, act func() error) error {
	_, err := spwnproject.Within(root, func() (struct{}, error) { return struct{}{}, act() })
	return err
}

func minds() mind.Minds {
	return mind.Minds{Layouts: rootModule{}}
}

func homes(t *testing.T) string {
	t.Helper()
	// invariant: the user's home and Agents' home are both under one
	// temporary folder of the test; the path of Agents' home is returned.
	base := t.TempDir()
	t.Setenv("HOME", filepath.Join(base, "home"))
	t.Setenv("SPWN_HOME", filepath.Join(base, "spwn-home"))
	return filepath.Join(base, "spwn-home")
}

func TestMinds(t *testing.T) {
	contracttest.Minds(t, func(t *testing.T) (contract.Minds, string) {
		homes(t)
		return minds(), t.TempDir()
	})
}

func TestTheUsersOwnAgentsAreThoseOfNoProject(t *testing.T) {
	contracttest.Minds(t, func(t *testing.T) (contract.Minds, string) {
		homes(t)
		return minds(), ""
	})
}

func TestAFolderWhoseNameIsRefusedIsListedByItsNameAlone(t *testing.T) {
	home := homes(t)
	m := minds()
	neo, err := m.Create(t.Context(), "", "neo", agents.Edit{})
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"a:b", `a\b`} {
		if err = os.MkdirAll(filepath.Join(home, "agents", name), 0o750); err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(filepath.Join(home, "agents", name, "agent.yaml"), []byte("description: made by hand\n"), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	before := held(t, home, map[string]string{})
	list, err := m.List(t.Context(), "")
	if want := []agents.Agent{{Name: "a:b"}, {Name: `a\b`}, neo.Agent}; err != nil || !slices.Equal(list, want) {
		t.Errorf("List = %+v, %v; want %+v", list, err, want)
	}
	for _, name := range []string{"a:b", `a\b`} {
		if _, err := m.Mind(t.Context(), "", name); !errors.Is(err, agents.ErrBadName) {
			t.Errorf("Mind of %q = %v; want ErrBadName", name, err)
		}
		if err := m.Delete(t.Context(), "", name); !errors.Is(err, agents.ErrBadName) {
			t.Errorf("Delete of %q = %v; want ErrBadName", name, err)
		}
	}
	if after := held(t, home, map[string]string{}); !maps.Equal(before, after) {
		t.Errorf("a refused name changed the tree:\nbefore\n%s\nafter\n%s", lines(before), lines(after))
	}
}

func TestDeletingAnAgentWhoseFolderIsALinkLeavesWhatItLinksTo(t *testing.T) {
	home := homes(t)
	disk := local.New(nil, nil, nil, nil).FS
	m := minds()
	if _, err := m.Create(t.Context(), "", "neo", agents.Edit{}); err != nil {
		t.Fatal(err)
	}
	target := filepath.Join(filepath.Dir(home), "elsewhere")
	if err := os.MkdirAll(filepath.Join(target, "playbooks"), 0o750); err != nil {
		t.Fatal(err)
	}
	for path, body := range map[string]string{"agent.yaml": "description: kept elsewhere\n", "playbooks/keep.md": "# kept\n"} {
		if err := os.WriteFile(filepath.Join(target, path), []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	before := held(t, target, map[string]string{})
	if err := disk.Symlink(target, filepath.Join(home, "agents", "linked")); err != nil {
		t.Fatal(err)
	}
	if err := m.Delete(t.Context(), "", "linked"); err != nil {
		t.Fatalf("Delete = %v", err)
	}
	if _, err := disk.Readlink(filepath.Join(home, "agents", "linked")); err == nil {
		t.Error("the link is still there")
	}
	if after := held(t, target, map[string]string{}); !maps.Equal(before, after) || len(after) != 4 {
		t.Errorf("deleting a linked agent changed what it links to:\nbefore\n%s\nafter\n%s", lines(before), lines(after))
	}
}

func TestAnImportThatCannotTellItsNameIsFreeRemovesNothingAndSaysItsCause(t *testing.T) {
	homes(t)
	disk := local.New(nil, nil, nil, nil).FS
	m := minds()
	from, folder := t.TempDir(), t.TempDir()
	if err := os.WriteFile(filepath.Join(from, "spwn.yaml"), []byte("name: from\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := m.Create(t.Context(), from, "neo", agents.Edit{}); err != nil {
		t.Fatal(err)
	}
	out, err := m.Export(t.Context(), from, "neo", folder)
	if err != nil {
		t.Fatal(err)
	}
	site := func(t *testing.T) (root, away string) {
		t.Helper()
		root, away = t.TempDir(), t.TempDir()
		for path, body := range map[string]string{
			filepath.Join(root, "spwn.yaml"):                           "name: site\n",
			filepath.Join(away, "agents", "neo", "SOUL.md"):            "the owner's own\n",
			filepath.Join(away, "agents", "neo", "playbooks", "p.md"):  "# kept\n",
			filepath.Join(away, "agents", "neo", "journal", "day.md"):  "kept\n",
			filepath.Join(away, "agents", "smith", "agent.yaml"):       "name: smith\n",
			filepath.Join(away, "elsewhere", "neo", "playbooks", "p"):  "kept\n",
			filepath.Join(away, "elsewhere", "neo", "journal", "day"):  "kept\n",
			filepath.Join(away, "elsewhere", "neo", "sessions", "one"): "kept\n",
		} {
			if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
				t.Fatal(err)
			}
		}
		return root, away
	}

	t.Run("the agents folder is a link out that holds the name", func(t *testing.T) {
		root, away := site(t)
		if err := disk.Symlink(filepath.Join(away, "agents"), filepath.Join(root, "agents")); err != nil {
			t.Fatal(err)
		}
		before := held(t, away, map[string]string{})
		_, err := m.Import(t.Context(), root, out.Archive, "neo")
		if err == nil || errors.Is(err, agents.ErrBadArchive) || errors.Is(err, agents.ErrNotFound) || !errors.Is(err, platform.ErrLink) {
			t.Errorf("Import = %v; want the link on the agents folder's way refused as itself, not as a bad archive", err)
		}
		if after := held(t, away, map[string]string{}); !maps.Equal(before, after) {
			t.Errorf("a refused import changed what the link points to:\nbefore\n%s\nafter\n%s", lines(before), lines(after))
		}
		if to, err := disk.Readlink(filepath.Join(root, "agents")); err != nil || to != filepath.Join(away, "agents") {
			t.Errorf("the link = %q, %v; want it left", to, err)
		}
	})

	for said, target := range map[string]string{"a link to a folder outside": "elsewhere/neo", "a dangling link": "nowhere"} {
		t.Run("the name is "+said, func(t *testing.T) {
			root, away := site(t)
			if err := os.MkdirAll(filepath.Join(root, "agents"), 0o750); err != nil {
				t.Fatal(err)
			}
			link := filepath.Join(root, "agents", "neo")
			if err := disk.Symlink(filepath.Join(away, target), link); err != nil {
				t.Fatal(err)
			}
			before := held(t, away, map[string]string{})
			_, err := m.Import(t.Context(), root, out.Archive, "neo")
			if err == nil || errors.Is(err, agents.ErrBadArchive) {
				t.Errorf("Import = %v; want the name refused as taken or as a link, never as a bad archive", err)
			}
			if after := held(t, away, map[string]string{}); !maps.Equal(before, after) {
				t.Errorf("a refused import changed what is outside:\nbefore\n%s\nafter\n%s", lines(before), lines(after))
			}
			if to, err := disk.Readlink(link); err != nil || to != filepath.Join(away, target) {
				t.Errorf("the owner's link = %q, %v; want it left as it was", to, err)
			}
		})
	}
}

func TestOneNameIsAgentsRule(t *testing.T) {
	for _, name := range append(contracttest.HostileNames(), "neo", "Neo_2.old", "create", "-x", "a b", "né") {
		if agents.OneName(name) != (platform.CheckName("agent", name) == nil) {
			t.Errorf("OneName(%q) = %v; Agents' rule says %v", name, agents.OneName(name), platform.CheckName("agent", name))
		}
	}
}

func held(t *testing.T, dir string, out map[string]string) map[string]string {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	out[dir] = "folder"
	for _, e := range entries {
		path := filepath.Join(dir, e.Name())
		if e.IsDir() {
			held(t, path, out)
			continue
		}
		body, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		out[path] = "file:" + string(body)
	}
	return out
}

func lines(held map[string]string) string {
	out := make([]string, 0, len(held))
	for path, what := range held {
		out = append(out, path+" "+what)
	}
	slices.Sort(out)
	return strings.Join(out, "\n")
}

func TestANameThatIsNotOneNameRemovesAndWritesNothing(t *testing.T) {
	for where, inProject := range map[string]bool{"in a project": true, "outside a project": false} {
		for _, name := range contracttest.HostileNames() {
			t.Run(where+"/"+name, func(t *testing.T) {
				base, beside := t.TempDir(), t.TempDir()
				// invariant: every folder a name of this table could reach, even
				// with the guard gone, is under one temporary folder of this
				// test: the testing package made it, beside the other it gave.
				if !filepath.IsAbs(base) || base == beside || filepath.Dir(base) != filepath.Dir(beside) {
					t.Fatalf("the tree is at %q, not a temporary folder of this test like %q", base, beside)
				}
				deep := filepath.Join(base, "a", "b", "c")
				home, spwnHome, root, folder := filepath.Join(deep, "home"), filepath.Join(deep, "spwn-home"), filepath.Join(deep, "site"), filepath.Join(deep, "out")
				t.Setenv("HOME", home)
				t.Setenv("SPWN_HOME", spwnHome)
				for path, body := range map[string]string{
					filepath.Join(home, "keep"):                  "the user's own\n",
					filepath.Join(spwnHome, "config.yaml"):       "kept: true\n",
					filepath.Join(spwnHome, "skills", "keep.md"): "# keep\n",
					filepath.Join(root, "spwn.yaml"):             "name: site\n",
					filepath.Join(root, "skills", "keep.md"):     "# keep\n",
					filepath.Join(folder, "keep"):                "kept\n",
				} {
					if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
						t.Fatal(err)
					}
					if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
						t.Fatal(err)
					}
				}
				project := ""
				if inProject {
					project = root
				}
				m := minds()
				if _, err := m.Create(t.Context(), project, "neo", agents.Edit{}); err != nil {
					t.Fatal(err)
				}
				out, err := m.Export(t.Context(), project, "neo", folder)
				if err != nil {
					t.Fatal(err)
				}
				before := held(t, base, map[string]string{})
				for method, err := range contracttest.Refusals(t.Context(), m, project, name, folder, out.Archive) {
					if !errors.Is(err, agents.ErrBadName) {
						t.Errorf("%s of %q = %v; want ErrBadName", method, name, err)
					}
				}
				if after := held(t, base, map[string]string{}); !maps.Equal(before, after) {
					t.Errorf("%q changed the tree:\nbefore\n%s\nafter\n%s", name, lines(before), lines(after))
				}
			})
		}
	}
}
