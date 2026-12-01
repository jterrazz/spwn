package specs_test

import (
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/setting"
	"spwn.sh/core/machine/setting/specs/fake"
	"spwn.sh/core/plugin"
	"spwn.sh/specs/systems"
)

// invariant: while the released Spwn still holds a machine, This Mac or one it runs, a setting is neither set nor
// taken back there: each is refused before its handler runs, in the one sentence of every call that acts, so no step
// runs, no block is written and nothing is kept; `settings show` still answers.
func TestASettingActsOnNoMachineTheReleasedSpwnHolds(t *testing.T) {
	for _, name := range []string{extension.ThisMac, "dev"} {
		store := fake.New()
		homes := homed(t, map[string]map[string]string{name: {".motd": "# the owner's greeting\n"}})
		brick := setting.Over(store, store, homes, []plugin.Effect{wallpaper, motd})
		machine := extensiontest.NewMachine(name, brick).On(systems.Ubuntu().With(paint(), strip())).Releasing()
		if name != extension.ThisMac {
			machine = machine.Hosted()
		}
		for _, words := range [][]string{
			{"settings", "set", "--on", name, "wallpaper", "blue"},
			{"settings", "set", "--on", name, "motd", "hi"},
			{"settings", "unset", "--on", name, "wallpaper"},
		} {
			exit, answered, refused := machine.Command(words...)
			if exit != 2 || answered != "" || refused != "extension.released: settings."+words[1] || len(machine.Ran) != 0 {
				t.Errorf("%v beside the released Spwn: exit %d, answered %q, refused %q, ran %q; want extension.released and nothing run", words, exit, answered, refused, machine.Ran)
			}
		}
		for _, setting := range []string{"wallpaper", "motd"} {
			if _, kept, err := store.Get(name, setting); err != nil || kept {
				t.Errorf("%s: the refused setting %s was kept (%v, %v)", name, setting, kept, err)
			}
		}
		if exit, _, refused := machine.Command("settings", "show", "--on", name, "wallpaper"); exit != 2 || refused != "settings.not-set: wallpaper" {
			t.Errorf("%s: settings show beside the released Spwn: exit %d, refused %q; want it answered", name, exit, refused)
		}
	}
}
