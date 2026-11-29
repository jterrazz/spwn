package specs_test

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage"
)

const (
	half   = "Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n"
	full   = "Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 9728000   757760      93% /\n"
	sweep  = `rm -rf "$HOME"/.cache/*`
	unread = "\n  the disk of the machine, or the folder of its images, could not be read\n  repair: check that the machine is running, then run it again\n"
)

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, storage.Extension())
}

// invariant: every declared outcome of the two calls, once, through the command the core derives, with the real
// adapter over a project folder that keeps one image. The streams are exact.
func TestEveryDeclaredOutcomeOfStorage(t *testing.T) {
	project := t.TempDir()
	t.Chdir(project)
	if err := os.MkdirAll(filepath.Join(project, ".spwn", "images"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(project, ".spwn", "images", "base.img"), make([]byte, 2*1024*1024), 0o644); err != nil {
		t.Fatal(err)
	}
	e := storage.Extension()
	dev := extensiontest.NewMachine("dev", e).Answer(half, 0, "df", "-Pk", "/").Answer("", 0, "sh", "-c", sweep)
	lab := extensiontest.NewMachine("lab", e).Answer(half, 0, "df", "-Pk", "/")
	off := extensiontest.NewMachine("off", e)
	outcomes := []struct {
		call    string
		outcome string
		on      *extensiontest.Machine
		args    []string
		exit    int
		stdout  string
		stderr  string
	}{
		{"storage.usage", "done", dev, []string{"storage", "usage", "dev"}, 0, "machine: dev\nused: 5120\nfree: 5120\nimages: 2\n", ""},
		{"storage.usage", "done, as a document", dev, []string{"storage", "usage", "dev", "--json"}, 0, `{"machine":"dev","used":5120,"free":5120,"images":2}` + "\n", ""},
		{"storage.usage", "storage.unreadable", off, []string{"storage", "usage", "off"}, 1, "", "error: storage.unreadable: off: `df` answered exit 127" + unread},

		{"storage.free", "confirmation.needed", dev, []string{"storage", "free", "dev"}, 2, "",
			"error: confirmation.needed: the caches of the machine, which its tools rebuild at their next run\n  the call destroys what is named above, and nothing confirmed it\n  repair: read what is lost, then run it again with --yes\n"},
		{"storage.free", "done", dev, []string{"storage", "free", "dev", "--yes"}, 0, "machine: dev\nfree: 5120\n", ""},
		{"storage.free", "storage.not-freed", off, []string{"storage", "free", "off", "--yes"}, 1, "",
			"error: storage.not-freed: off: exit 127\n  the machine did not let its caches go\n  repair: check what holds them on the machine, then run it again\n"},
		{"storage.free", "storage.unreadable", extensiontest.NewMachine("mute", e).Answer("", 0, "sh", "-c", sweep), []string{"storage", "free", "mute", "--yes"}, 1, "",
			"error: storage.unreadable: mute: `df` answered exit 127" + unread},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, stdout, stderr := o.on.Command(o.args...)
		if exit != o.exit || stdout != o.stdout || stderr != o.stderr {
			t.Errorf("%s, %s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", o.call, o.outcome, exit, o.exit, stdout, o.stdout, stderr, o.stderr)
		}
		proven[o.call+" "+o.outcome] = true
	}
	if len(lab.Ran) != 0 {
		t.Errorf("a machine nobody asked ran %q", lab.Ran)
	}
	for _, bound := range e.Calls {
		meta := bound(nil).Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		if meta.Confirms && !proven[meta.Name+" confirmation.needed"] {
			t.Errorf("%s destroys, and no specification proves it asks first", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}

// invariant: the key plans one step when the machine has less free than its file declares, and none when it has
// enough; the check finds a disk under a tenth free, and says the command that repairs it.
func TestTheKeyAndTheCheckReadTheSameDisk(t *testing.T) {
	e := storage.Extension()
	ctx := context.Background()
	tight := extensiontest.NewMachine("dev", e).Answer(full, 0, "df", "-Pk", "/")
	steps, err := e.Keys[0].Plan(ctx, tight, json.RawMessage(`{"free":2000}`))
	if err != nil || len(steps) != 1 || steps[0].Does != "free the caches of dev: 740 MB free, 2000 wanted" {
		t.Errorf("less free than wanted: got %+v, %v", steps, err)
	}
	if steps, err := e.Keys[0].Plan(ctx, tight, json.RawMessage(`{"free":500}`)); err != nil || len(steps) != 0 {
		t.Errorf("enough free: got %+v, %v", steps, err)
	}
	findings, err := e.Checks[0].Read(ctx, tight)
	want := extension.Finding{Says: "dev is nearly full: 740 MB free of 10240", Repair: "run `storage free dev`"}
	if err != nil || len(findings) != 1 || findings[0] != want {
		t.Errorf("a disk under a tenth free: got %+v, %v", findings, err)
	}
	if findings, err := e.Checks[0].Read(ctx, tight.Configure("nearly-full", "5")); err != nil || len(findings) != 0 {
		t.Errorf("the same disk, configured to warn under a twentieth: got %+v, %v", findings, err)
	}
}
