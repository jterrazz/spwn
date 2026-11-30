package specs_test

import (
	"context"
	"encoding/json"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	systemcontract "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/setting"
	"spwn.sh/core/machine/setting/specs/fake"
	"spwn.sh/core/plugin"
	"spwn.sh/specs/systems/released"
)

// value: the key `settings` as a Machinefile carries it out: one plan prepared, then the act it prepared; a key that
// sets settings asks no rights, so it is handed none.
func carried(t *testing.T, part extension.Extension, machine extension.Machine, wanted string, gone ...string) (extension.Prepared, error) {
	t.Helper()
	if len(part.Keys) != 1 || part.Keys[0].Name != "settings" || part.Keys[0].Prepare == nil {
		t.Fatalf("the brick gives no key `settings` that carries out its own steps")
	}
	var raw json.RawMessage
	if wanted != "" {
		raw = json.RawMessage(wanted)
	}
	prepared, err := part.Keys[0].Prepare(context.Background(), machine, raw, gone)
	if err != nil {
		return prepared, err
	}
	_, err = prepared.Carry(context.Background(), nil)
	return prepared, err
}

// invariant: the key `settings` sets a value through the path of `settings set` alone: a block lands between its
// markers and every byte of the owner's around it stays; the plan names the file it writes; a setting whose kept value
// is the one the file says plans nothing.
func TestTheKeySetsThroughTheMarkedBlocks(t *testing.T) {
	his := "# the owner's greeting\nhello\n"
	home := seed(t, map[string]string{".motd": his})
	door := func(context.Context, extension.Machine) (systemcontract.Files, error) { return contracttest.Door(home) }
	store := fake.New()
	part := setting.Over(store, store, door, []plugin.Effect{motd})
	dev := extensiontest.NewMachine("dev", part)
	prepared, err := carried(t, part, dev, `{"motd":"hi"}`)
	if err != nil {
		t.Fatalf("the key: %v", err)
	}
	if len(prepared.Steps) != 1 || prepared.Steps[0].Does() != "set motd to hi" || !slices.Equal(prepared.Steps[0].Files(), []string{".motd"}) {
		t.Errorf("the plan: %+v", prepared.Steps)
	}
	if got, _ := os.ReadFile(filepath.Join(home, ".motd")); string(got) != his+"# >>> spwn setting motd >>>\nhi\n# <<< spwn setting motd <<<\n" {
		t.Errorf("the file holds\n%q", got)
	}
	if again, err := carried(t, part, dev, `{"motd":"hi"}`); err != nil || len(again.Steps) != 0 {
		t.Errorf("a value kept as the file says plans %d steps, %v", len(again.Steps), err)
	}
	if _, err := carried(t, part, dev, `{"motd":"hi","nothing":"at all"}`); err == nil || err.Error() != "settings.unknown-setting: nothing" {
		t.Errorf("a setting nothing gives: %v", err)
	}
}

// invariant: asked to take back, the key takes back only a setting whose value this Mac keeps for the machine, through
// the path of `settings unset`: the block goes and the owner's file is his again, byte for byte; a setting Spwn never
// kept there is not taken back.
func TestTheKeyTakesBackOnlyWhatItKept(t *testing.T) {
	his := "# the owner's greeting\nhello\n"
	home := seed(t, map[string]string{".motd": his, ".ssh/authorized_keys": public(1) + "\n"})
	door := func(context.Context, extension.Machine) (systemcontract.Files, error) { return contracttest.Door(home) }
	store := fake.New()
	part := setting.Over(store, store, door, []plugin.Effect{motd, key})
	dev := extensiontest.NewMachine("dev", part)
	if _, err := carried(t, part, dev, `{"motd":"hi"}`); err != nil {
		t.Fatalf("the first apply: %v", err)
	}
	keys := tree(t, home)[".ssh/authorized_keys"]
	prepared, err := carried(t, part, dev, `{}`, "motd", "key")
	if err != nil {
		t.Fatalf("the removal: %v", err)
	}
	if len(prepared.Removes) != 1 || prepared.Removes[0].Item != "motd" {
		t.Errorf("the removals planned: %+v", prepared.Removes)
	}
	if got, _ := os.ReadFile(filepath.Join(home, ".motd")); string(got) != his {
		t.Errorf("the file holds\n%q", got)
	}
	if tree(t, home)[".ssh/authorized_keys"] != keys {
		t.Errorf("a setting Spwn never kept was taken back")
	}
	if _, set, _ := store.Get("dev", "motd"); set {
		t.Errorf("a setting taken back is still kept")
	}
}

// invariant: a block the owner deleted since the key wrote it is his choice, as an edited one is: a Machinefile that
// changes its value later does not write it back, the file stays his byte for byte and the kept value stays the last
// one.
func TestTheKeyLeavesOutABlockTheOwnerDeleted(t *testing.T) {
	his := "# the owner's greeting\nhello\n"
	home := seed(t, map[string]string{".motd": his})
	door := func(context.Context, extension.Machine) (systemcontract.Files, error) { return contracttest.Door(home) }
	store := fake.New()
	part := setting.Over(store, store, door, []plugin.Effect{motd})
	dev := extensiontest.NewMachine("dev", part)
	if _, err := carried(t, part, dev, `{"motd":"hi"}`); err != nil {
		t.Fatalf("the first apply: %v", err)
	}
	file := filepath.Join(home, ".motd")
	if err := os.WriteFile(file, []byte(his), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := carried(t, part, dev, `{"motd":"hey"}`); err == nil || err.Error() != "settings.deleted-block: motd: .motd" {
		t.Errorf("a value changed over a deleted block: %v", err)
	}
	if got, _ := os.ReadFile(file); string(got) != his {
		t.Errorf("a deleted block was written back:\n%q", got)
	}
	if last, _, _ := store.Get("dev", "motd"); last != "hi" {
		t.Errorf("the kept value moved to %q", last)
	}
}

// invariant: before Spwn Next replaces the released Spwn on this Mac, the key changes no file of its home: in a home
// seeded with the released Spwn's whole tree and the owner's configuration of git, a file that declares a setting by
// steps or by blocks for this Mac refuses its plan, and every file is the same bytes with the same mode.
func TestThisMacsHomeIsUntouchedByTheKey(t *testing.T) {
	files := maps.Clone(released.Tree)
	files[".gitconfig"] = "[user]\n\tname = Owner\n"
	home := seed(t, files)
	seen := tree(t, home)
	door := func(context.Context, extension.Machine) (systemcontract.Files, error) { return contracttest.Door(home) }
	store := fake.New()
	part := setting.Over(store, store, door, []plugin.Effect{wallpaper, motd})
	mac := extensiontest.NewMachine(extension.ThisMac, part)
	for wanted, refused := range map[string]string{
		`{"wallpaper":"blue"}`: "settings.not-here-yet: wallpaper",
		`{"motd":"hi"}`:        "settings.not-here-yet: motd",
	} {
		if _, err := carried(t, part, mac, wanted); err == nil || err.Error() != refused {
			t.Errorf("%s on this Mac: %v", wanted, err)
		}
	}
	if err := store.Set(extension.ThisMac, "motd", "hi"); err != nil {
		t.Fatal(err)
	}
	if _, err := carried(t, part, mac, ``, "motd"); err == nil || err.Error() != "settings.not-here-yet: motd" {
		t.Errorf("taking back a block on this Mac: %v", err)
	}
	if len(mac.Ran) > 0 {
		t.Errorf("this Mac ran %v", mac.Ran)
	}
	if after := tree(t, home); !maps.Equal(seen, after) {
		t.Errorf("this Mac's home changed")
	}
}
