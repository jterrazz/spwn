package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/app"
	engined "spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/command"
)

// invariant: a copy, laid as git lays one under the folder of the copies, is read through the door like any source: a
// link it holds, to a file outside, as a commit of a hostile repository checks one out, is refused and what it points
// at is never read, by every call that reads the source and by the tree read.
func TestALinkInsideAGitCopyIsRefusedAndWhatItPointsAtIsNeverRead(t *testing.T) {
	outside := filepath.Join(t.TempDir(), "secret.yaml")
	lay(t, outside, secret)
	home, data := t.TempDir(), t.TempDir()
	copy := filepath.Join(data, "sources", "acme")
	lay(t, filepath.Join(copy, "plugins", "lint.yaml"), "kind: plugin\nsummary: 'Lint.'\n")
	if err := os.Symlink(outside, filepath.Join(copy, "plugins", "stolen.yaml")); err != nil {
		t.Fatal(err)
	}
	lay(t, filepath.Join(copy, ".git", "HEAD"), "ref: refs/heads/main\n")
	sources := &record{held: []engined.Source{{Name: "acme", Address: "https://github.com/acme/tools.git", Commit: strings.Repeat("c", 40)}}}
	shelved, err := app.Shelve(app.Shelf{Project: t.TempDir(), Data: data, Home: home, Sources: sources})
	if err != nil {
		t.Fatal(err)
	}
	for _, args := range [][]string{{"library", "show", "@acme/stolen"}, {"library", "list", "--source", "acme"}, {"library", "validate", "@acme/lint"}} {
		exit, answered, refused := command.Program{Name: "spwn", Calls: shelved.Calls}.Told(context.Background(), args)
		if strings.Contains(answered+refused, "secret outside") {
			t.Errorf("%v read the file a link of the copy points at: %s%s", args, answered, refused)
		}
		if args[1] == "show" && exit == 0 {
			t.Errorf("%v answered a link of the copy: %s", args, answered)
		}
	}
	if read, err := shelved.Files(context.Background(), "@acme/stolen"); err == nil {
		t.Errorf("the tree read took a link of the copy: %v", read)
	}
	if read, err := os.ReadFile(outside); err != nil || string(read) != secret {
		t.Errorf("the file outside changed: %q, %v", read, err)
	}
}
