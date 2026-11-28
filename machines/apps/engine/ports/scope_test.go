package ports_test

import (
	"strconv"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

// invariant: a VM's Ports page lists its shares and its listeners alone,
// under the Mac it is on, even while it is down; a Mac's lists it whole.
func TestTheVMScopeKeepsItsPortsUnderItsMac(t *testing.T) {
	infra := machine.Ref{Name: "infra", On: "mac-mini"}
	all := ports.AllMachines{Macs: []ports.MacPorts{
		{Name: "macbook-pro", ThisMac: true, Shared: []ports.SharedPort{{VM: "linux-1", GuestPort: 5173}}},
		{Name: "mac-mini", Range: &ports.Range{Low: 40000, High: 40999},
			Shared: []ports.SharedPort{{VM: "linux-3", GuestPort: 8080}},
			Ports:  []ports.Port{{Machine: infra, Port: 443, Answer: ports.Unreachable}, {Machine: machine.Ref{Name: "mac-mini"}, Port: 5000}}},
	}}
	got := ports.Of(all, "infra")
	if len(got.Macs) != 1 || got.Macs[0].Name != "mac-mini" || len(got.Macs[0].Shared) != 0 || got.Macs[0].Range != nil {
		t.Fatalf("infra's scope is %+v", got)
	}
	if ps := got.Macs[0].Ports; len(ps) != 1 || ps[0].Port != 443 || ps[0].Answer != ports.Unreachable {
		t.Fatalf("infra's ports are %+v", ps)
	}
	if mini := ports.Of(all, "mac-mini"); len(mini.Macs) != 1 || len(mini.Macs[0].Ports) != 2 || len(mini.Macs[0].Shared) != 1 {
		t.Fatalf("mac-mini's scope is %+v", mini)
	}
	if none := ports.Of(all, "agent-7f"); len(none.Macs) != 0 {
		t.Fatalf("a VM with no port lists %+v", none)
	}
}

func TestAVMNameTwoMacsBearIsScopedByItsAddressAndThisMacsFirst(t *testing.T) {
	// invariant: the scope names a VM as an address does: `<vm>.<mac>` is
	// that Mac's alone, whatever the listing's order, and the bare name is
	// This Mac's own before another Mac's; a Mac that does not hold it
	// lists nothing for it.
	all := ports.AllMachines{Macs: []ports.MacPorts{
		{Name: "mini", Shared: []ports.SharedPort{{VM: "dev", GuestPort: 3000}}},
		{Name: "macbook", ThisMac: true, Shared: []ports.SharedPort{{VM: "dev", GuestPort: 4000}}},
		{Name: "air", Shared: []ports.SharedPort{{VM: "other", GuestPort: 5000}}},
	}}
	for typed, want := range map[string]string{"dev": "macbook:4000", "dev.macbook": "macbook:4000", "dev.mini": "mini:3000", "dev.air": "", "other": "air:5000", "nope.mini": ""} {
		got := ""
		if of := ports.Of(all, typed); len(of.Macs) == 1 && len(of.Macs[0].Shared) == 1 {
			got = of.Macs[0].Name + ":" + strconv.Itoa(of.Macs[0].Shared[0].GuestPort)
		} else if len(of.Macs) != 0 {
			t.Errorf("%q lists %+v", typed, of.Macs)
		}
		if got != want {
			t.Errorf("%q is scoped to %q; want %q", typed, got, want)
		}
	}
}
