package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/app"
	engined "spwn.sh/core/engine/engine/contract"
)

// value: the record of the sources as the engine would keep it, in memory.
type record struct{ held []engined.Source }

func (r *record) List(context.Context) ([]engined.Source, error) { return r.held, nil }

func (r *record) Get(_ context.Context, name string) (engined.Source, bool, error) {
	for _, one := range r.held {
		if one.Name == name {
			return one, true, nil
		}
	}
	return engined.Source{}, false, nil
}

func (r *record) Follow(context.Context, engined.Source) error { return nil }

func (r *record) Forget(context.Context, string) error { return nil }

// invariant: an entry that is a folder is read whole by the one tree read of the Library, its file and every file of
// the folder beside it by its path in the source; a link among them, or a folder that is one, fails the whole read,
// and what it points at is never said.
func TestAnEntryIsReadWholeAsAFolderAndALinkInItIsRefused(t *testing.T) {
	outside := t.TempDir()
	lay(t, filepath.Join(outside, "secret.md"), secret)
	project := t.TempDir()
	lay(t, filepath.Join(project, "agents", "scout.yaml"), "kind: agent\nsummary: 'Scout.'\n")
	lay(t, filepath.Join(project, "agents", "scout", "prompt.md"), "Look around.\n")
	lay(t, filepath.Join(project, "agents", "scout", "skills", "map.md"), "Draw the map.\n")
	lay(t, filepath.Join(project, "agents", "linked.yaml"), "kind: agent\nsummary: 'Linked.'\n")
	lay(t, filepath.Join(project, "agents", "linked", "prompt.md"), "Look around.\n")
	if err := os.Symlink(filepath.Join(outside, "secret.md"), filepath.Join(project, "agents", "linked", "stolen.md")); err != nil {
		t.Fatal(err)
	}
	lay(t, filepath.Join(project, "agents", "folded.yaml"), "kind: agent\nsummary: 'Folded.'\n")
	if err := os.Symlink(outside, filepath.Join(project, "agents", "folded")); err != nil {
		t.Fatal(err)
	}
	shelved, err := app.Shelve(app.Shelf{Project: project, Sources: &record{}})
	if err != nil {
		t.Fatal(err)
	}
	read, err := shelved.Files(context.Background(), "scout")
	paths := []string{}
	for file := range read {
		paths = append(paths, file)
	}
	slices.Sort(paths)
	if want := []string{"agents/scout.yaml", "agents/scout/prompt.md", "agents/scout/skills/map.md"}; err != nil || !slices.Equal(paths, want) || string(read["agents/scout/prompt.md"]) != "Look around.\n" {
		t.Errorf("the folder of scout reads %v, %v; want %v", paths, err, want)
	}
	for _, name := range []string{"linked", "folded"} {
		read, err := shelved.Files(context.Background(), name)
		if err == nil {
			t.Errorf("%s holds a link and is read: %v", name, read)
		}
		if err != nil && strings.Contains(err.Error(), "secret outside") {
			t.Errorf("%s: the refusal says what the link points at: %v", name, err)
		}
		for _, bytes := range read {
			if strings.Contains(string(bytes), "secret outside") {
				t.Errorf("%s: the read says what the link points at", name)
			}
		}
	}
}
