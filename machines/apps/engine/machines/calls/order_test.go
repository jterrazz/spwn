package calls_test

import (
	"context"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	machinesfake "github.com/jterrazz/studio-station/apps/engine/machines/adapter/fake"
	machines "github.com/jterrazz/studio-station/apps/engine/machines/calls"
	machinescontract "github.com/jterrazz/studio-station/apps/engine/machines/contract"
	setupcontract "github.com/jterrazz/studio-station/apps/engine/setup/contract"
)

func TestAPageFindsAMachineInTheOrderAnAddressIsResolvedIn(t *testing.T) {
	// invariant: the order is written twice, since the pages and the views
	// may not import core/call: in Resolve, the Resolver over this Mac's
	// own lookup, which every call and `--on` go through, and in
	// machines.Find, which every page, view and listing goes through. Both
	// are run here, as they are, over one set of machines: macbook holds
	// dev, mini and owner-studio, beside owner-mac-mini, owner-mini and air, which
	// hold dev, dev and other, and owner-studio, which holds none. A VM of
	// This Mac comes before a Mac's whole name and its short one, a Mac is
	// never the end of a name, an address is that Mac's VM alone, and its
	// Mac half is read as a bare name is: `dev.mini` names no Mac while
	// This Mac holds a VM `mini`.
	stored := memoryPrefs{}
	p := machines.Prefs{Name: setupcontract.Name(stored), Macs: machinescontract.Macs(stored), VMUser: machinescontract.VMUser(stored)}
	if err := p.Name.Set("macbook"); err != nil {
		t.Fatal(err)
	}
	others := map[string][]string{"owner-mac-mini": {"dev"}, "owner-mini": {"dev"}, "air": {"other"}, "owner-studio": nil}
	records := map[string]model.MacRecord{}
	for mac := range others {
		records[mac] = model.MacRecord{}
	}
	if err := p.Macs.Set(records); err != nil {
		t.Fatal(err)
	}
	store := machinesfake.NewStore()
	for _, vm := range []string{"dev", "mini", "owner-studio"} {
		if err := store.Put(context.Background(), model.Record{Name: vm, Lifetime: model.Persistent}); err != nil {
			t.Fatal(err)
		}
	}
	ask := func(_ context.Context, macs []string, answered func(string, model.MacView)) {
		for _, mac := range macs {
			view := model.MacView{Name: mac, User: "owner", Reachable: true}
			for _, vm := range others[mac] {
				view.VMs = append(view.VMs, model.VM{Name: vm})
			}
			answered(mac, view)
		}
	}
	m := machines.New(&stillMac{at: time.Unix(0, 0)}, nil, p, store, noTailnet{}, nil, nil, nil, machines.Options{ThisMachine: catalog.Mac, User: "owner", Ask: ask})
	all, err := m.AllMachines(context.Background(), false)
	if err != nil {
		t.Fatal(err)
	}
	said := func(vm, computer string) string {
		if vm == "" {
			return computer
		}
		return vm + "@" + computer
	}
	for typed, want := range map[string]string{
		"dev": "dev@macbook", "dev.macbook": "dev@macbook", "dev.owner-mac-mini": "dev@owner-mac-mini", "dev.mac-mini": "dev@owner-mac-mini",
		"dev.air": "", "other": "other@air", "nope.owner-mac-mini": "", "nope": "",
		"mini": "mini@macbook", "mini.owner-mac-mini": "", "mini.owner-mini": "", "dev.mini": "", "dev.owner-mini": "dev@owner-mini", "dev.owner-studio": "",
		"owner-mac-mini": "owner-mac-mini", "mac-mini": "owner-mac-mini", "owner-mini": "owner-mini", "macbook": "macbook",
		"owner-studio": "owner-studio@macbook", "studio": "owner-studio",
	} {
		resolved := ""
		if target, err := m.Resolve(context.Background(), typed); err == nil {
			resolved = said(target.VM(), target.Computer())
		}
		found := ""
		if f, ok := model.FindTyped(all, typed); ok && f.IsVM {
			found = said(f.VM.Name, f.Mac.Name)
		} else if ok {
			found = f.Mac.Name
		}
		if resolved != want || found != want {
			t.Errorf("%q: Resolve says %q, machines.Find %q; want %q of both", typed, resolved, found, want)
		}
	}
}
