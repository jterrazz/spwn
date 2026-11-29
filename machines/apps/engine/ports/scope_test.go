package ports_test

import (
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
	got := ports.Of(all, ports.Scope{VM: "infra", Computer: "mac-mini"})
	if len(got.Macs) != 1 || got.Macs[0].Name != "mac-mini" || len(got.Macs[0].Shared) != 0 || got.Macs[0].Range != nil {
		t.Fatalf("infra's scope is %+v", got)
	}
	if ps := got.Macs[0].Ports; len(ps) != 1 || ps[0].Port != 443 || ps[0].Answer != ports.Unreachable {
		t.Fatalf("infra's ports are %+v", ps)
	}
	if mini := ports.Of(all, ports.Scope{Computer: "mac-mini"}); len(mini.Macs) != 1 || len(mini.Macs[0].Ports) != 2 || len(mini.Macs[0].Shared) != 1 {
		t.Fatalf("mac-mini's scope is %+v", mini)
	}
	if none := ports.Of(all, ports.Scope{VM: "agent-7f", ThisComputer: true}); len(none.Macs) != 0 {
		t.Fatalf("a VM with no port lists %+v", none)
	}
}

func TestAScopeIsItsOwnMacAndNoOtherWhateverTheListingsOrder(t *testing.T) {
	// invariant: a scope keeps the Mac it names and no other: a VM two Macs
	// bear is each Mac's own, this Mac is the one the listing marks whatever
	// its name, and a Mac named as this Mac's VM, or by the end of its name,
	// is not matched.
	all := ports.AllMachines{Macs: []ports.MacPorts{
		{Name: "sam-mac-mini", Shared: []ports.SharedPort{{VM: "dev", GuestPort: 3000}}},
		{Name: "macbook", ThisMac: true, Shared: []ports.SharedPort{{VM: "dev", GuestPort: 4000}, {VM: "mac-mini", GuestPort: 4500}}},
	}}
	port := func(s ports.Scope) int {
		of := ports.Of(all, s)
		if len(of.Macs) != 1 || len(of.Macs[0].Shared) != 1 {
			return 0
		}
		return of.Macs[0].Shared[0].GuestPort
	}
	if got := port(ports.Scope{VM: "dev", ThisComputer: true}); got != 4000 {
		t.Errorf("this Mac's dev is :%d", got)
	}
	if got := port(ports.Scope{VM: "dev", Computer: "sam-mac-mini"}); got != 3000 {
		t.Errorf("sam-mac-mini's dev is :%d", got)
	}
	if got := port(ports.Scope{VM: "mac-mini", ThisComputer: true}); got != 4500 {
		t.Errorf("this Mac's VM mac-mini is :%d", got)
	}
	if got := ports.Of(all, ports.Scope{Computer: "mac-mini"}); len(got.Macs) != 0 {
		t.Errorf("the end of a Mac's name lists %+v", got.Macs)
	}
	if got := ports.Of(all, ports.Scope{Computer: "macbook"}); len(got.Macs) != 0 {
		t.Errorf("this Mac named as another lists %+v", got.Macs)
	}
}
