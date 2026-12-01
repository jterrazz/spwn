package specs_test

import (
	"errors"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/setting"
	"spwn.sh/core/machine/setting/internal/domain"
	"spwn.sh/core/machine/setting/specs/fake"
	"spwn.sh/core/plugin"
	"spwn.sh/specs/systems"
)

type full struct{}

var errFull = errors.New("the disk is full")

func (full) Set(string, string, string) error         { return errFull }
func (full) Get(string, string) (string, bool, error) { return "", false, errFull }
func (full) Unset(string, string) error               { return errFull }

// value: a setting of the proofs, given by code under a name the brick has never heard of.
var wallpaper = plugin.Effect{
	Name:    "wallpaper",
	Summary: "The colour of the wall.",
	Set: func(value string) ([]extension.Step, error) {
		if value == "none" {
			return nil, errors.New("a wallpaper is a colour")
		}
		return []extension.Step{extension.Writes("paint the wall "+value, []string{"paint", value}, ".wall")}, nil
	},
	Undo: []extension.Step{extension.Writes("strip the wall", []string{"strip"}, ".wall")},
}

type outcome struct {
	call     string
	outcome  string
	on       *extensiontest.Machine
	args     []string
	exit     int
	answered string
	refused  string
}

const (
	unknown     = "settings.unknown-setting: volume"
	notSet      = "settings.not-set: timezone"
	storeFailed = "settings.store-failed: timezone: the disk is full"
)

// invariant: every declared outcome of every call of the brick, once, through the command derived from its
// declaration, on a machine held in memory. A setting is declared both ways: `timezone` by data, `wallpaper` by
// code. The streams are exact.
func TestEveryDeclaredOutcomeOfSetting(t *testing.T) {
	store := fake.New(domain.Declared{Name: "timezone", Values: []string{"utc", "europe/paris"}})
	given := []plugin.Effect{wallpaper, motd}
	homes := homed(t, map[string]map[string]string{
		"dev":  {},
		"box":  {".motd": "# >>> spwn setting motd >>>\nhis\n"},
		"cell": {".motd": "# >>> spwn setting motd >>>\nhi\n# <<< spwn setting motd <<<\n"},
		"nook": {".motd": "# the owner's greeting\n"},
	})
	kept, unkept := setting.Over(store, store, homes, given), setting.Over(store, full{}, homes, given)
	dev := extensiontest.NewMachine("dev", kept).On(systems.Ubuntu().With(paint(), strip()))
	papered := systems.Ubuntu().With(paint(), strip())
	papered.Ground.Files[papered.Ground.Home+glued] = ""
	lab := extensiontest.NewMachine("lab", kept).On(papered)
	onFull := extensiontest.NewMachine("dev", unkept)
	box, cell, here := extensiontest.NewMachine("box", kept), extensiontest.NewMachine("cell", kept), extensiontest.NewMachine(extension.ThisMac, kept)
	nook := extensiontest.NewMachine("nook", kept)
	for _, held := range []string{"box", "lab", "nook"} {
		if err := store.Set(held, "motd", "hi"); err != nil {
			t.Fatal(err)
		}
	}
	outcomes := []outcome{
		{"settings.set", "done, by the blocks of a setting given by code", dev, []string{"settings", "set", "--on", "dev", "motd", "hi"}, 0,
			`{"machine":"dev","name":"motd","value":"hi","effect":"write the block of .motd"}` + "\n", ""},
		{"settings.set", "done, a block already as Spwn writes it", dev, []string{"settings", "set", "--on", "dev", "motd", "hi"}, 0,
			`{"machine":"dev","name":"motd","value":"hi","effect":"the block of .motd is already as Spwn writes it"}` + "\n", ""},
		{"settings.unset", "no word, nothing taken back", dev, []string{"settings", "unset", "--on", "dev", "motd"}, 2, "",
			"confirmation.needed: the setting motd on the machine, taken back as far as it is still exactly Spwn's"},
		{"settings.unset", "done, by taking its block back", dev, []string{"settings", "unset", "--on", "dev", "motd", "--yes"}, 0,
			`{"machine":"dev","name":"motd","effect":"take the block of .motd back"}` + "\n", ""},
		{"settings.set", "settings.damaged-block", box, []string{"settings", "set", "--on", "box", "motd", "hi"}, 2, "",
			"settings.damaged-block: motd: .motd: the block setting motd is damaged: its start at line 1 never ends"},
		{"settings.unset", "settings.damaged-block", box, []string{"settings", "unset", "--on", "box", "motd", "--yes"}, 2, "",
			"settings.damaged-block: motd: .motd: the block setting motd is damaged: its start at line 1 never ends"},
		{"settings.set", "settings.owners-block", cell, []string{"settings", "set", "--on", "cell", "motd", "hey"}, 2, "", "settings.owners-block: motd: .motd"},
		{"settings.set", "settings.deleted-block", nook, []string{"settings", "set", "--on", "nook", "motd", "hey"}, 2, "", "settings.deleted-block: motd: .motd"},
		{"settings.set", "settings.no-home", lab, []string{"settings", "set", "--on", "lab", "motd", "hi"}, 1, "", "settings.no-home: motd on lab: no door reaches this home"},
		{"settings.unset", "settings.no-home", lab, []string{"settings", "unset", "--on", "lab", "motd", "--yes"}, 1, "", "settings.no-home: motd on lab: no door reaches this home"},
		{"settings.set", "settings.not-here-yet", here, []string{"settings", "set", "--on", extension.ThisMac, "motd", "hi"}, 2, "", "settings.not-here-yet: motd"},
		{"settings.unset", "settings.not-here-yet", here, []string{"settings", "unset", "--on", extension.ThisMac, "wallpaper", "--yes"}, 2, "", "settings.not-here-yet: wallpaper"},

		{"settings.set", "done", dev, []string{"settings", "set", "--on", "dev", "timezone", "utc"}, 0, `{"machine":"dev","name":"timezone","value":"utc","effect":"kept"}` + "\n", ""},
		{"settings.set", "done, a second time", dev, []string{"settings", "set", "--on", "dev", "timezone", "europe/paris"}, 0,
			`{"machine":"dev","name":"timezone","value":"europe/paris","effect":"kept"}` + "\n", ""},
		{"settings.set", "done, by the steps of a setting given by code", dev, []string{"settings", "set", "--on", "dev", "wallpaper", "blue"}, 0,
			`{"machine":"dev","name":"wallpaper","value":"blue","effect":"paint the wall blue"}` + "\n", ""},
		{"settings.show", "done", dev, []string{"settings", "show", "--on", "dev", "timezone"}, 0, `{"machine":"dev","name":"timezone","value":"europe/paris"}` + "\n", ""},
		{"settings.show", "done, for a setting given by code", dev, []string{"settings", "show", "--on", "dev", "wallpaper"}, 0, `{"machine":"dev","name":"wallpaper","value":"blue"}` + "\n", ""},
		{"settings.unset", "done", dev, []string{"settings", "unset", "--on", "dev", "wallpaper", "--yes"}, 0, `{"machine":"dev","name":"wallpaper","effect":"strip the wall"}` + "\n", ""},
		{"settings.unset", "done, for a setting the store declares", dev, []string{"settings", "unset", "--on", "dev", "timezone", "--yes"}, 0, `{"machine":"dev","name":"timezone","effect":"forgotten"}` + "\n", ""},

		{"settings.set", "settings.unknown-setting", dev, []string{"settings", "set", "--on", "dev", "volume", "3"}, 2, "", unknown},
		{"settings.show", "settings.unknown-setting", dev, []string{"settings", "show", "--on", "dev", "volume"}, 2, "", unknown},
		{"settings.unset", "settings.unknown-setting", dev, []string{"settings", "unset", "--on", "dev", "volume", "--yes"}, 2, "", unknown},
		{"settings.set", "settings.bad-value", dev, []string{"settings", "set", "--on", "dev", "timezone", "mars"}, 2, "", "settings.bad-value: timezone=mars"},
		{"settings.set", "settings.bad-value, refused by the code that gives the setting", dev, []string{"settings", "set", "--on", "dev", "wallpaper", "none"}, 2, "",
			"settings.bad-value: wallpaper=none: a wallpaper is a colour"},
		{"settings.set", "settings.not-applied", dev, []string{"settings", "set", "--on", "dev", "wallpaper", "red"}, 1, "", "settings.not-applied: wallpaper: paint the wall red (exit 1)"},
		{"settings.show", "nothing was kept of the value that was not applied", dev, []string{"settings", "show", "--on", "dev", "wallpaper"}, 2, "", "settings.not-set: wallpaper"},
		{"settings.show", "settings.not-set", dev, []string{"settings", "show", "--on", "dev", "timezone"}, 2, "", notSet},
		{"settings.unset", "settings.not-set", dev, []string{"settings", "unset", "--on", "dev", "timezone", "--yes"}, 2, "", notSet},
		{"settings.set", "set on a machine that cannot take it back", lab, []string{"settings", "set", "--on", "lab", "wallpaper", "blue"}, 0,
			`{"machine":"lab","name":"wallpaper","value":"blue","effect":"paint the wall blue"}` + "\n", ""},
		{"settings.unset", "settings.not-applied", lab, []string{"settings", "unset", "--on", "lab", "wallpaper", "--yes"}, 1, "", "settings.not-applied: wallpaper: strip the wall (exit 1)"},

		{"settings.set", "settings.store-failed", onFull, []string{"settings", "set", "--on", "dev", "timezone", "utc"}, 1, "", storeFailed},
		{"settings.show", "settings.store-failed", onFull, []string{"settings", "show", "--on", "dev", "timezone"}, 1, "", storeFailed},
		{"settings.unset", "settings.store-failed", onFull, []string{"settings", "unset", "--on", "dev", "timezone", "--yes"}, 1, "", storeFailed},
		{"settings.show", "a machine this host does not have", dev, []string{"settings", "show", "--on", "ghost", "timezone"}, 2, "", "extension.no-machine: ghost"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := o.on.Command(o.args...)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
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
	extensiontest.Conforms(t, setting.Over(store, store, nil, nil))
}
