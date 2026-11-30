package specs_test

import (
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/extensions/storage"
	"spwn.sh/specs/systems"
)

const (
	half  = "Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n"
	sweep = `rm -rf "$HOME"/.cache/*`
)

// invariant: every declared outcome of the two calls, once, through the command the core derives. A read runs on a
// fake system; a cache freed runs `sh`, which no model answers yet, so its machine is told what it prints. The
// streams are exact.
func TestEveryDeclaredOutcomeOfStorage(t *testing.T) {
	t.Chdir(t.TempDir())
	e := storage.Extension()
	shown := extensiontest.NewMachine("dev", e).On(systems.Ubuntu())
	freed := extensiontest.NewMachine("dev", e).Answer(half, 0, "df", "-Pk", "/").Answer("", 0, "sh", "-c", sweep)
	lab := extensiontest.NewMachine("lab", e).On(systems.Ubuntu())
	off := extensiontest.NewMachine("off", e).Unplug()
	outcomes := []struct {
		call     string
		outcome  string
		on       *extensiontest.Machine
		args     []string
		exit     int
		answered string
		refused  string
	}{
		{"storage.show", "done", shown, []string{"storage", "show", "--on", "dev"}, 0, `{"machine":"dev","used":4748,"free":24839,"images":0,"rebuilt":[],"unread":[]}` + "\n", ""},
		{"storage.show", "storage.unreadable", off, []string{"storage", "show", "--on", "off"}, 1, "", "storage.unreadable: off: the machine does not answer"},

		{"storage.free", "confirmation.needed", freed, []string{"storage", "free", "--on", "dev"}, 2, "", "confirmation.needed: the caches of the machine, which its tools rebuild at their next run"},
		{"storage.free", "done", freed, []string{"storage", "free", "--on", "dev", "--yes"}, 0, `{"machine":"dev","free":5120}` + "\n", ""},
		{"storage.free", "storage.not-freed", extensiontest.NewMachine("off", e), []string{"storage", "free", "--on", "off", "--yes"}, 1, "", "storage.not-freed: off: exit 127"},
		{"storage.free", "storage.unreadable", extensiontest.NewMachine("mute", e).Answer("", 0, "sh", "-c", sweep), []string{"storage", "free", "--on", "mute", "--yes"}, 1, "",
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
