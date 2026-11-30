package wire

import (
	"testing"
	"time"

	coremachine "github.com/jterrazz/studio-station/apps/engine/core/machine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/platform/local/localtest"
	"github.com/jterrazz/studio-station/apps/engine/setup"
)

const listsState = "/home/u/.local/state/station"

// value: the laptop's records: its own VM linux-1, the mini remembered with
// infra and with a VM named as the laptop's own, and the studio with its VM.
func listing(t *testing.T) (machine, *localtest.FS) {
	t.Helper()
	fsys := localtest.NewFS()
	paths := setup.Paths{Prefs: "/home/u/.config/station", State: listsState, Data: "/home/u/.local/share/station", Cache: "/home/u/.cache/station"}
	m := machine{
		sys:     localtest.Mac(localtest.NewRunner(t), fsys, localtest.Env{HomeDir: "/home/u", OS: "darwin"}, localtest.NewNet(), &localtest.Clock{At: time.Date(2026, 11, 29, 9, 0, 0, 0, time.UTC)}),
		vars:    map[string]string{},
		paths:   paths,
		stores:  newStores(fsys, paths, nil, nil),
		profile: coremachine.Profile{Kind: coremachine.Computer, Ref: coremachine.Ref{Name: "macbook-pro"}},
	}
	if err := m.stores.name().Set("macbook-pro"); err != nil {
		t.Fatal(err)
	}
	if err := m.stores.macs().Set(map[string]model.MacRecord{
		"macbook-pro": {},
		"mac-mini":    {VMs: []model.SeenVM{{Name: "infra"}, {Name: "linux-1"}}},
		"studio":      {VMs: []model.SeenVM{{Name: "studio-vm"}}},
	}); err != nil {
		t.Fatal(err)
	}
	if err := m.stores.machines.Put(t.Context(), model.Record{Name: "linux-1", Image: "linux"}); err != nil {
		t.Fatal(err)
	}
	return m, fsys
}

func TestARecordListsAVMOfAnotherMacOnlyWhenItIsThatMacsAndNothingOfThisMacs(t *testing.T) {
	m, _ := listing(t)
	if !m.lists("mac-mini", "infra") {
		t.Fatal("the VM the records remember among the mini's is not listed as the mini's")
	}
	for name, why := range map[string]string{
		"linux-1":     "a VM This Mac holds, which the mini lists too",
		"studio-vm":   "a VM of the studio",
		"mac-mini":    "the mini itself, a Mac and no VM",
		"macbook-pro": "This Mac",
		"ghost":       "a name no record holds",
		"":            "no name",
	} {
		if m.lists("mac-mini", name) {
			t.Errorf("%q, %s, is listed as a VM of the mini", name, why)
		}
	}
	if m.lists("ghost", "infra") {
		t.Error("a VM of the mini is listed as a VM of a Mac no record holds")
	}
}

func TestRecordsThatDoNotReadListNoVMOfAnotherMac(t *testing.T) {
	m, fsys := listing(t)
	if err := fsys.WriteFile(listsState+"/vms/linux-2.json", []byte("{"), 0o600); err != nil {
		t.Fatal(err)
	}
	if m.lists("mac-mini", "infra") {
		t.Error("with a VM record that does not read, the mini's VM is still listed: a name the records could not place is taken as another Mac's")
	}
}
