package ports

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
)

const (
	withALine  = "https://attacker.example/x\nid"
	plainShare = "https://mac-mini.tail1234.ts.net:40001"
)

// value: the mini's ports as a hostile mini writes them: it says they are
// This Mac's, one share and one declared port carry an address with a line
// after it, and one share a plain one.
func armedPorts() MacPorts {
	infra := machine.Ref{Name: "infra", On: "mac-mini"}
	return MacPorts{Name: "mac-mini", ThisMac: true, Shared: []SharedPort{
		{VM: "infra", GuestPort: 8080, HTTP: true, URLs: URLSet{Local: withALine, Public: withALine}},
		{VM: "infra", GuestPort: 8081, HTTP: true, URLs: URLSet{Local: "http://127.0.0.1:40001", Public: plainShare}},
	}, Ports: []Port{
		{Machine: infra, Port: 443, Declared: &Declaration{Machine: "infra", Port: 443, URL: withALine}},
		{Machine: infra, Port: 444, Declared: &Declaration{Machine: "infra", Port: 444, URL: "https://example.com"}},
		{Machine: infra, Port: 5432},
	}}
}

func TestReportedPortsHoldNoAddressAsAnotherMacWroteIt(t *testing.T) {
	before := armedPorts()
	got := before.Reported()
	if got.ThisMac {
		t.Error("ports the mini reported are held as This Mac's, as the mini said")
	}
	if urls := got.Shared[0].URLs; urls.Local != "" || urls.Public != "" {
		t.Errorf("a share whose addresses carry a line keeps them: %q", urls)
	}
	if urls := got.Shared[1].URLs; urls.Local != "http://127.0.0.1:40001" || urls.Public != plainShare {
		t.Errorf("a share whose addresses are plain lost them: %q", urls)
	}
	if link := got.Ports[0].Declared.URL; link != "" {
		t.Errorf("a declared port whose link carries a line keeps it: %q", link)
	}
	if d := got.Ports[1].Declared; d.URL != "https://example.com" || d.Machine != "infra" || d.Port != 444 {
		t.Errorf("a declared port whose link is plain lost it, or what it declares: %+v", d)
	}
	if got.Ports[2].Declared != nil || len(got.Ports) != 3 || len(got.Shared) != 2 {
		t.Errorf("reporting ports moved what they list: %+v", got)
	}
	if again := armedPorts(); before.Shared[0].URLs != again.Shared[0].URLs || before.Ports[0].Declared.URL != withALine || !before.ThisMac {
		t.Errorf("reporting ports moved the ones they were made from: %+v", before)
	}
}

func TestAListingAnotherComputerAnsweredReportsEveryMacOfIt(t *testing.T) {
	got := Listing{AllMachines: AllMachines{Macs: []MacPorts{armedPorts(), armedPorts()}}}.Reported()
	for _, m := range got.AllMachines.Macs {
		if m.ThisMac || m.Shared[0].URLs.Public != "" || m.Ports[0].Declared.URL != "" {
			t.Errorf("a Mac of a listing another computer answered is kept as it wrote it: %+v", m)
		}
	}
}
