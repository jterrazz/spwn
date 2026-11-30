package uses_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/engine/internal/infrastructure/uses"
	"spwn.sh/core/engine/system"
	files "spwn.sh/core/engine/system/contract"
)

// value: the door of a home that refuses to write the choice of one terminal, as when it is held or changed under it.
type holding struct {
	files.Files
	held string
}

func (h holding) Write(ctx context.Context, name string, data []byte, mode files.Permissions, seen files.Seen) error {
	if filepath.Base(name) == h.held {
		return errors.New("held")
	}
	return h.Files.Write(ctx, name, data, mode, seen)
}

func folder(t *testing.T, held string) (uses.Folder, string) {
	t.Helper()
	home := t.TempDir()
	kept := filepath.Join(home, ".local/state/spwn-next", contract.UseFolder)
	if err := os.MkdirAll(kept, 0o700); err != nil {
		t.Fatal(err)
	}
	for terminal, choice := range map[string]string{
		"t1": `{"machine":"build","since":"2026-11-30T14:02:00Z"}`,
		"t2": `{"machine":"lab","before":"build"}`,
		"t3": `{"machine":"lab"}`,
		"t4": `{"machine":"build"}`,
	} {
		if err := os.WriteFile(filepath.Join(kept, terminal), []byte(choice+"\n"), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	door := func() (string, files.Files, error) {
		opened, err := system.Folder(home)
		return home, holding{Files: opened, held: held}, err
	}
	return uses.Folder{Home: door, State: filepath.Join(home, ".local/state/spwn-next")}, kept
}

func holds(t *testing.T, kept, name, want string) {
	t.Helper()
	read, err := os.ReadFile(filepath.Join(kept, name))
	if err != nil || string(read) != want+"\n" {
		t.Errorf("%s holds %q, %v; want %q", name, read, err, want)
	}
}

// invariant: a rename rewrites every choice that names the machine, as used or as before, and leaves the others as
// they are; with every choice rewritten, no file of renames is written.
func TestARenameRewritesEveryChoiceThatNamesTheMachine(t *testing.T) {
	chosen, kept := folder(t, "")
	if err := chosen.Follow(context.Background(), "build", "forge"); err != nil {
		t.Fatal(err)
	}
	holds(t, kept, "t1", `{"machine":"forge","since":"2026-11-30T14:02:00Z"}`)
	holds(t, kept, "t2", `{"machine":"lab","before":"forge"}`)
	holds(t, kept, "t3", `{"machine":"lab"}`)
	holds(t, kept, "t4", `{"machine":"forge"}`)
	if _, err := os.Stat(filepath.Join(kept, contract.Renames)); !os.IsNotExist(err) {
		t.Errorf("a rename that missed no choice wrote the file of renames: %v", err)
	}
}

// invariant: a choice that cannot be rewritten leaves the rename in the file of renames, and the next renames carry
// it on to the newest name; a name renamed to is taken out of it as old.
func TestAChoiceNotRewrittenLeavesTheRenameBesideIt(t *testing.T) {
	chosen, kept := folder(t, "t4")
	if err := chosen.Follow(context.Background(), "build", "forge"); err == nil {
		t.Error("a rename that missed a choice says nothing")
	}
	holds(t, kept, "t1", `{"machine":"forge","since":"2026-11-30T14:02:00Z"}`)
	holds(t, kept, "t4", `{"machine":"build"}`)
	holds(t, kept, contract.Renames, `{"build":"forge"}`)
	if err := chosen.Follow(context.Background(), "forge", "kiln"); err != nil {
		t.Fatal(err)
	}
	holds(t, kept, contract.Renames, `{"build":"kiln"}`)
	if err := chosen.Follow(context.Background(), "lab", "build"); err != nil {
		t.Fatal(err)
	}
	holds(t, kept, contract.Renames, `{}`)
}
