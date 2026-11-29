package specs_test

import (
	"errors"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/effect"
	"spwn.sh/core/machine/setting"
	"spwn.sh/core/machine/setting/internal/domain"
	"spwn.sh/core/machine/setting/specs/fake"
)

type full struct{}

var errFull = errors.New("the disk is full")

func (full) Set(string, string, string) error         { return errFull }
func (full) Get(string, string) (string, bool, error) { return "", false, errFull }
func (full) Unset(string, string) error               { return errFull }

// value: a setting of the proofs, given by code under a name the brick has never heard of.
var wallpaper = effect.Effect{
	Name:    "wallpaper",
	Summary: "The colour of the wall.",
	Set: func(value string) ([]extension.Step, error) {
		if value == "none" {
			return nil, errors.New("a wallpaper is a colour")
		}
		return []extension.Step{{Does: "paint the wall " + value, Run: []string{"paint", value}}}, nil
	},
	Undo: []extension.Step{{Does: "strip the wall", Run: []string{"strip"}}},
}

type outcome struct {
	call    string
	outcome string
	on      *extensiontest.Machine
	args    []string
	exit    int
	stdout  string
	stderr  string
}

const (
	unknown      = "error: settings.unknown-setting: volume\n  no plugin of the store holds this setting\n  repair: declare it in the `entry.yaml` of a plugin, under `settings`, or check the name\n"
	notSet       = "error: settings.not-set: timezone\n  the setting was never set on this machine\n  repair: set it first with `settings set`\n"
	storeFailed  = "error: settings.store-failed: timezone: the disk is full\n  the settings could not be read or written\n  repair: check the rights of the `.spwn/` and `store/` folders, then run it again\n"
	badValueTail = "\n  the setting does not take this value\n  repair: give one of the values the setting declares\n"
	notApplied   = "\n  a step of the setting did not succeed on the machine, and the value was not kept\n  repair: check that the machine is running, then run it again\n"
)

// invariant: every declared outcome of every call of the brick, once, through the command derived from its
// declaration, on a machine held in memory. A setting is declared both ways: `timezone` by data, `wallpaper` by
// code. The streams are exact.
func TestEveryDeclaredOutcomeOfSetting(t *testing.T) {
	store := fake.New(domain.Declared{Name: "timezone", Values: []string{"utc", "europe/paris"}})
	given := []effect.Effect{wallpaper}
	kept, unkept := setting.Over(store, store, given), setting.Over(store, full{}, given)
	dev := extensiontest.NewMachine("dev", kept).Answer("", 0, "paint", "blue").Answer("", 0, "strip")
	lab := extensiontest.NewMachine("lab", kept).Answer("", 0, "paint", "blue")
	onFull := extensiontest.NewMachine("dev", unkept)
	outcomes := []outcome{
		{"settings.set", "done", dev, []string{"settings", "set", "dev", "timezone", "utc"}, 0, "machine: dev\nname: timezone\nvalue: utc\neffect: kept\n", ""},
		{"settings.set", "done, as a document", dev, []string{"settings", "set", "dev", "timezone", "europe/paris", "--json"}, 0,
			`{"machine":"dev","name":"timezone","value":"europe/paris","effect":"kept"}` + "\n", ""},
		{"settings.set", "done, by the steps of a setting given by code", dev, []string{"settings", "set", "dev", "wallpaper", "blue"}, 0,
			"machine: dev\nname: wallpaper\nvalue: blue\neffect: paint the wall blue\n", ""},
		{"settings.show", "done", dev, []string{"settings", "show", "dev", "timezone"}, 0, "machine: dev\nname: timezone\nvalue: europe/paris\n", ""},
		{"settings.show", "done, as a document", dev, []string{"settings", "show", "dev", "wallpaper", "--json"}, 0,
			`{"machine":"dev","name":"wallpaper","value":"blue"}` + "\n", ""},
		{"settings.unset", "done", dev, []string{"settings", "unset", "dev", "wallpaper"}, 0, "machine: dev\nname: wallpaper\neffect: strip the wall\n", ""},
		{"settings.unset", "done, for a setting the store declares", dev, []string{"settings", "unset", "dev", "timezone", "--json"}, 0,
			`{"machine":"dev","name":"timezone","effect":"forgotten"}` + "\n", ""},

		{"settings.set", "settings.unknown-setting", dev, []string{"settings", "set", "dev", "volume", "3"}, 2, "", unknown},
		{"settings.show", "settings.unknown-setting", dev, []string{"settings", "show", "dev", "volume"}, 2, "", unknown},
		{"settings.unset", "settings.unknown-setting", dev, []string{"settings", "unset", "dev", "volume"}, 2, "", unknown},
		{"settings.set", "settings.bad-value", dev, []string{"settings", "set", "dev", "timezone", "mars"}, 2, "",
			"error: settings.bad-value: timezone=mars" + badValueTail},
		{"settings.set", "settings.bad-value, refused by the code that gives the setting", dev, []string{"settings", "set", "dev", "wallpaper", "none"}, 2, "",
			"error: settings.bad-value: wallpaper=none: a wallpaper is a colour" + badValueTail},
		{"settings.set", "settings.not-applied", dev, []string{"settings", "set", "dev", "wallpaper", "red"}, 1, "",
			"error: settings.not-applied: wallpaper: paint the wall red (exit 127)" + notApplied},
		{"settings.show", "nothing was kept of the value that was not applied", dev, []string{"settings", "show", "dev", "wallpaper"}, 2, "",
			"error: settings.not-set: wallpaper\n  the setting was never set on this machine\n  repair: set it first with `settings set`\n"},
		{"settings.show", "settings.not-set", dev, []string{"settings", "show", "dev", "timezone"}, 2, "", notSet},
		{"settings.show", "settings.not-set, as a document", dev, []string{"settings", "show", "dev", "timezone", "--json"}, 2,
			`{"error":{"code":"settings.not-set","type":"not-found","subject":"timezone","when":"the setting was never set on this machine","repair":"set it first with ` + "`settings set`" + `"}}` + "\n", ""},
		{"settings.unset", "settings.not-set", dev, []string{"settings", "unset", "dev", "timezone"}, 2, "", notSet},
		{"settings.set", "set on a machine that cannot take it back", lab, []string{"settings", "set", "lab", "wallpaper", "blue"}, 0,
			"machine: lab\nname: wallpaper\nvalue: blue\neffect: paint the wall blue\n", ""},
		{"settings.unset", "settings.not-applied", lab, []string{"settings", "unset", "lab", "wallpaper"}, 1, "",
			"error: settings.not-applied: wallpaper: strip the wall (exit 127)" + notApplied},

		{"settings.set", "settings.store-failed", onFull, []string{"settings", "set", "dev", "timezone", "utc"}, 1, "", storeFailed},
		{"settings.show", "settings.store-failed", onFull, []string{"settings", "show", "dev", "timezone"}, 1, "", storeFailed},
		{"settings.unset", "settings.store-failed", onFull, []string{"settings", "unset", "dev", "timezone"}, 1, "", storeFailed},
		{"settings.show", "a machine this host does not have", dev, []string{"settings", "show", "ghost", "timezone"}, 2, "",
			"error: extension.no-machine: ghost\n  this host has no machine of that name\n  repair: run `machines list` to read the names\n"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, stdout, stderr := o.on.Command(o.args...)
		if exit != o.exit || stdout != o.stdout || stderr != o.stderr {
			t.Errorf("%s, %s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", o.call, o.outcome, exit, o.exit, stdout, o.stdout, stderr, o.stderr)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, bound := range kept.Calls {
		meta := bound(nil).Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}

// invariant: the brick gives through the API what an extension would, and passes the suite an extension passes.
func TestTheBrickConformsToTheAPI(t *testing.T) {
	store := fake.New()
	extensiontest.Conforms(t, setting.Over(store, store, nil))
}
