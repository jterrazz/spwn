package specs_test

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/app"
	engined "spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/command"
)

// invariant: a copy git laid is read through the door like any source: a link it holds, to a file outside, is refused
// and what it points at is never read, by every call that reads the source and by the tree read.
func TestALinkInsideAGitCopyIsRefusedAndWhatItPointsAtIsNeverRead(t *testing.T) {
	outside := filepath.Join(t.TempDir(), "secret.yaml")
	lay(t, outside, secret)
	home, data := t.TempDir(), t.TempDir()
	copy := filepath.Join(data, "sources", "acme")
	lay(t, filepath.Join(copy, "plugins", "lint.yaml"), "kind: plugin\nsummary: 'Lint.'\n")
	if err := os.Symlink(outside, filepath.Join(copy, "plugins", "stolen.yaml")); err != nil {
		t.Fatal(err)
	}
	git := func(args ...string) string {
		t.Helper()
		run := exec.Command("git", append([]string{"-C", copy}, args...)...)
		run.Env = []string{"PATH=/usr/local/bin:/usr/bin:/bin", "HOME=" + home, "GIT_CONFIG_NOSYSTEM=1", "GIT_AUTHOR_NAME=a", "GIT_AUTHOR_EMAIL=a@a", "GIT_COMMITTER_NAME=a", "GIT_COMMITTER_EMAIL=a@a"}
		said, err := run.CombinedOutput()
		if err != nil {
			t.Fatalf("git %v: %v %s", args, err, said)
		}
		return strings.TrimSpace(string(said))
	}
	git("init", "--quiet")
	git("add", "plugins")
	git("commit", "--quiet", "--no-verify", "-m", "one")
	if mode := git("ls-files", "--stage", "plugins/stolen.yaml"); !strings.HasPrefix(mode, "120000 ") {
		t.Fatalf("the copy does not hold the link as git keeps one: %s", mode)
	}
	sources := &record{held: []engined.Source{{Name: "acme", Address: "https://github.com/acme/tools.git", Commit: git("rev-parse", "HEAD")}}}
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
