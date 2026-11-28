package wire

import (
	"context"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	coremachine "github.com/jterrazz/studio-station/apps/engine/core/machine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
)

func TestAPageFindsAMachineInTheOrderAnAddressIsResolvedIn(t *testing.T) {
	// invariant: the order is written twice, since the pages and the views
	// may not import core/call: once in call.Resolver, which every call and
	// `--on` go through, once in machines.Find, which every page, view and
	// listing goes through. Both are held here to one table over one set of
	// machines: macbook holds dev and mini, beside sam-mac-mini (mac-mini,
	// holds dev), sam-mini (mini, holds dev) and air (holds other). A VM of
	// This Mac comes before a Mac's short name, a Mac is its whole name or
	// its short one and never the end of a name, and an address is that
	// Mac's VM alone.
	vms := func(names ...string) []model.VM {
		out := make([]model.VM, len(names))
		for i, n := range names {
			out[i] = model.VM{Name: n}
		}
		return out
	}
	all := model.AllMachines{Macs: []model.MacView{
		{Name: "sam-mac-mini", User: "sam", Reachable: true, VMs: vms("dev")},
		{Name: "sam-mini", User: "sam", Reachable: true, VMs: vms("dev")},
		{Name: "macbook", User: "sam", ThisMac: true, Reachable: true, VMs: vms("dev", "mini")},
		{Name: "air", User: "sam", Reachable: true, VMs: vms("other")},
	}}
	computers := map[string]string{"sam-mac-mini": "sam-mac-mini", "mac-mini": "sam-mac-mini", "sam-mini": "sam-mini", "mini": "sam-mini", "air": "air"}
	own := map[string]bool{"dev": true, "mini": true}
	held := map[string]bool{"sam-mac-mini/dev": true, "sam-mini/dev": true, "air/other": true}
	resolver := call.Resolver{
		This: coremachine.Ref{Name: "macbook"},
		Kind: coremachine.Computer,
		Computer: func(name string) (string, bool) {
			full, known := computers[name]
			return full, known
		},
		VM: func(name string) bool { return own[name] },
		Holder: func(_ context.Context, vm string) (string, error) {
			if vm == "other" {
				return "air", nil
			}
			return "", call.NoMachine(vm)
		},
		Holds: func(_ context.Context, computer, vm string) (bool, error) { return held[computer+"/"+vm], nil },
	}
	said := func(vm, computer string) string {
		if vm == "" {
			return computer
		}
		return vm + "@" + computer
	}
	for typed, want := range map[string]string{
		"dev": "dev@macbook", "dev.macbook": "dev@macbook", "dev.sam-mac-mini": "dev@sam-mac-mini", "dev.mac-mini": "dev@sam-mac-mini",
		"dev.air": "", "other": "other@air", "nope.sam-mac-mini": "", "nope": "",
		"mini": "mini@macbook", "mini.sam-mac-mini": "", "mini.sam-mini": "", "dev.mini": "dev@sam-mini",
		"sam-mac-mini": "sam-mac-mini", "mac-mini": "sam-mac-mini", "sam-mini": "sam-mini", "macbook": "macbook",
	} {
		at, err := coremachine.ParseAddress(typed)
		if err != nil {
			t.Fatal(err)
		}
		resolved := ""
		if target, err := resolver.Resolve(context.Background(), at); err == nil {
			resolved = said(target.VM(), target.Computer())
		}
		found := ""
		if f, ok := model.Find(all, at); ok && f.IsVM {
			found = said(f.VM.Name, f.Mac.Name)
		} else if ok {
			found = f.Mac.Name
		}
		if resolved != want || found != want {
			t.Errorf("%q: the Resolver says %q, machines.Find %q; want %q of both", typed, resolved, found, want)
		}
	}
}
