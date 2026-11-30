package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/app"
	"spwn.sh/core"
	"spwn.sh/core/kernel/command"
)

// value: what the folder outside a project holds, a channel the board of the project must never read or add to.
const theirs = "{\"text\":\"theirs\"}\n"

// value: the board of the composed program, told one command on a project made for the run beside a folder outside
// it that holds a channel of its own; what it answered, and what the folder outside holds after.
func boarded(t *testing.T, lay func(project, outside string), args ...string) (int, string, string, string) {
	t.Helper()
	project, outside := t.TempDir(), t.TempDir()
	if err := os.WriteFile(filepath.Join(outside, "general.jsonl"), []byte(theirs), 0o644); err != nil {
		t.Fatal(err)
	}
	lay(project, outside)
	composed, err := app.Over(core.World{})
	if err != nil {
		t.Fatal(err)
	}
	exit, answered, refused := command.Program{Name: "spwn", Calls: composed.Calls}.Told(context.Background(), append(args, "--project", project))
	kept, err := os.ReadFile(filepath.Join(outside, "general.jsonl"))
	if err != nil {
		t.Fatal(err)
	}
	return int(exit), answered, strings.ReplaceAll(refused, project, "PROJECT"), string(kept)
}

// invariant: the board reaches the files of a project through the one door: a channel that is a second name of a file
// outside the project, or a folder `board/` that is a link out of it, is neither read nor added to, and what is outside
// is left byte for byte.
func TestTheBoardNeverLeavesItsProject(t *testing.T) {
	hardLinked := func(project, outside string) {
		if err := os.Mkdir(filepath.Join(project, "board"), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.Link(filepath.Join(outside, "general.jsonl"), filepath.Join(project, "board", "general.jsonl")); err != nil {
			t.Fatal(err)
		}
	}
	linked := func(project, outside string) {
		if err := os.Symlink(outside, filepath.Join(project, "board")); err != nil {
			t.Fatal(err)
		}
	}
	for _, c := range []struct {
		name    string
		lay     func(project, outside string)
		args    []string
		refused string
	}{
		{"a post to a channel of a second name", hardLinked, []string{"board", "post", "general", "mine"}, "board.store-failed: PROJECT: system.two-names: board/general.jsonl"},
		{"a read of a channel of a second name", hardLinked, []string{"board", "read", "general"}, "board.store-failed: PROJECT: system.two-names: board/general.jsonl"},
		{"a post through a folder that is a link", linked, []string{"board", "post", "general", "mine"}, "board.store-failed: PROJECT: system.link: board"},
		{"a read through a folder that is a link", linked, []string{"board", "read", "general"}, "board.store-failed: PROJECT: system.link: board/general.jsonl"},
	} {
		t.Run(c.name, func(t *testing.T) {
			exit, answered, refused, kept := boarded(t, c.lay, c.args...)
			if exit != 1 || answered != "" || refused != c.refused {
				t.Errorf("exit %d, answered %q, refused %q, want %q", exit, answered, refused, c.refused)
			}
			if kept != theirs {
				t.Errorf("the channel outside is now %q", kept)
			}
		})
	}
}
