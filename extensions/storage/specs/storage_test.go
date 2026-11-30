package specs_test

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage"
)

const (
	half  = "Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n"
	full  = "Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 9728000   757760      93% /\n"
	sweep = `rm -rf "$HOME"/.cache/*`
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
	dev := extensiontest.NewMachine("dev", e).Answer(half, 0, "df", "-Pk", "/").Answer("", 0, "sh", "-c", sweep).
		Answer("du: cannot access 'Library/Caches/Homebrew': No such file or directory\n", 1, "du", "-skPx", "Library/Caches/Homebrew").
		Answer("3072\t.npm/_cacache\n", 0, "du", "-skPx", ".npm/_cacache")
	lab := extensiontest.NewMachine("lab", e).Answer(half, 0, "df", "-Pk", "/")
	off := extensiontest.NewMachine("off", e)
	outcomes := []struct {
		call     string
		outcome  string
		on       *extensiontest.Machine
		args     []string
		exit     int
		answered string
		refused  string
	}{
		{"storage.show", "done", dev, []string{"storage", "show", "dev"}, 0, `{"machine":"dev","used":5120,"free":5120,"images":2,"rebuilt":[{"plugin":"npm","goes":"npm cache","size":3}],"unread":["Library/Developer/Xcode/DerivedData"]}` + "\n", ""},
		{"storage.show", "storage.unreadable", off, []string{"storage", "show", "off"}, 1, "", "storage.unreadable: off: `df` answered exit 127"},

		{"storage.free", "confirmation.needed", dev, []string{"storage", "free", "dev"}, 2, "", "confirmation.needed: the caches of the machine, which its tools rebuild at their next run"},
		{"storage.free", "done", dev, []string{"storage", "free", "dev", "--yes"}, 0, `{"machine":"dev","free":5120}` + "\n", ""},
		{"storage.free", "storage.not-freed", off, []string{"storage", "free", "off", "--yes"}, 1, "", "storage.not-freed: off: exit 127"},
		{"storage.free", "storage.unreadable", extensiontest.NewMachine("mute", e).Answer("", 0, "sh", "-c", sweep), []string{"storage", "free", "mute", "--yes"}, 1, "",
			"storage.unreadable: mute: `df` answered exit 127"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := o.on.Command(o.args...)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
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

// invariant: the page draws what was read and nothing else: a folder that is not there is no row, one that could not
// be read is named and never sized, the npm cache is said by its word, and each folder is sized on its own file system
// with no link followed.
func TestThePageSaysWhatWasReadAndNamesWhatWasNot(t *testing.T) {
	e := storage.Extension()
	answer := json.RawMessage(`{"machine":"dev","used":5120,"free":5120,"images":2,"rebuilt":[{"plugin":"npm","goes":"npm cache","size":3072}],"unread":["Library/Developer/Xcode/DerivedData"]}`)
	document, err := e.Pages[0].Blocks(answer)
	if err != nil {
		t.Fatal(err)
	}
	drawn, err := json.Marshal(document)
	if err != nil {
		t.Fatal(err)
	}
	want := `{"actions":[{"kind":"call","asks":{"kind":"yes"},"call":"storage.free","label":"Free 3 GB","target":"dev","weight":"primary"},{"kind":"call","asks":{"kind":"none"},"call":"storage.move","label":"Move a folder","waits":"Waits for the sheet that picks the folder to move.","weight":"plain"}],` +
		`"blocks":[{"kind":"shares","parts":[{"amount":{"unit":"GB","value":3},"label":"Caches"},{"amount":{"unit":"GB","value":2},"label":"Not sorted yet"}],"rest":{"amount":{"unit":"GB","value":5},"label":"Free"}},` +
		`{"kind":"table","aside":{"kind":"text","quiet":true,"text":"by plugin · nothing of yours is lost · not read: Library/Developer/Xcode/DerivedData"},"columns":["Plugin","What goes","Size",""],"none":"Nothing can be rebuilt.",` +
		`"rows":[[{"kind":"named","label":"npm","mark":"plugin","nested":false},{"kind":"text","quiet":true,"text":"npm cache"},{"kind":"amount","amount":{"unit":"GB","value":3}},{"kind":"action","action":{"kind":"call","asks":{"kind":"none"},"call":"storage.free","label":"Free","target":"npm","weight":"plain"}}]],"title":"Can be rebuilt"}],` +
		`"says":"dev · 5 GB used of 10 GB"}`
	if string(drawn) != want {
		t.Errorf("the page:\n got %s\nwant %s", drawn, want)
	}
	dev := extensiontest.NewMachine("dev", e).Answer(half, 0, "df", "-Pk", "/")
	if exit, _, refused := dev.Command("storage", "show", "dev"); exit != 0 || !slices.Contains(dev.Ran, "du -skPx .npm/_cacache") {
		t.Errorf("exit %d, %q: ran %q", exit, refused, dev.Ran)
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
