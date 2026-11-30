package machines

import (
	"testing"
)

func TestANameFindsThisMacsVMThenAMacWholeThenShortAndNeverByAnEnd(t *testing.T) {
	// invariant: the sixteen addresses of the ports listing's table, over
	// macbook (This Mac, listed third, holds dev and mini) beside
	// sam-mac-mini, sam-mini and air: the Macs listed first never win a bare
	// name This Mac's VM bears, `mini` is never sam-mac-mini by its end, and
	// an address finds that Mac's VM or nothing.
	vms := func(names ...string) []VM {
		out := make([]VM, len(names))
		for i, n := range names {
			out[i] = VM{Name: n}
		}
		return out
	}
	all := AllMachines{Macs: []MacView{
		{Name: "sam-mac-mini", User: "sam", Reachable: true, VMs: vms("dev")},
		{Name: "sam-mini", User: "sam", Reachable: true, VMs: vms("dev")},
		{Name: "macbook", User: "sam", ThisMac: true, Reachable: true, VMs: vms("dev", "mini")},
		{Name: "air", User: "sam", Reachable: true, VMs: vms("other")},
	}}
	for typed, want := range map[string]string{
		"dev": "dev@macbook", "dev.macbook": "dev@macbook", "dev.sam-mac-mini": "dev@sam-mac-mini", "dev.mac-mini": "dev@sam-mac-mini",
		"dev.air": "", "other": "other@air", "nope.sam-mac-mini": "", "nope": "",
		"mini": "mini@macbook", "mini.sam-mac-mini": "", "mini.sam-mini": "", "dev.mini": "", "dev.sam-mini": "dev@sam-mini",
		"sam-mac-mini": "sam-mac-mini", "mac-mini": "sam-mac-mini", "sam-mini": "sam-mini", "macbook": "macbook",
	} {
		got := ""
		if f, ok := FindTyped(all, typed); ok && f.IsVM {
			got = f.VM.Name + "@" + f.Mac.Name
		} else if ok {
			got = f.Mac.Name
		}
		if got != want {
			t.Errorf("%q finds %q; want %q", typed, got, want)
		}
	}
	twice := AllMachines{Macs: []MacView{
		{Name: "sam-mac-mini", User: "sam", VMs: vms("dev")},
		{Name: "sam-mini", User: "sam", VMs: vms("dev")},
		{Name: "macbook", User: "sam", ThisMac: true},
	}}
	if f, ok := FindTyped(twice, "dev"); ok {
		t.Errorf("dev, on two other Macs, finds %+v; want nothing until its Mac is named", f)
	}
	if got := AddressOf(all.Macs[0], "dev") + " " + AddressOf(all.Macs[2], "dev"); got != "dev.sam-mac-mini dev" {
		t.Errorf("the addresses of dev are %q; want another Mac's with its Mac, This Mac's bare", got)
	}
}
