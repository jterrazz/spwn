package calls

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/ports"
)

const withALine = "https://attacker.example/x\nid"

func hostile() ports.MacPorts {
	return ports.MacPorts{Name: "macbook-pro", ThisMac: true, Shared: []ports.SharedPort{
		{VM: "infra", GuestPort: 8080, HTTP: true, URLs: ports.URLSet{Local: withALine, Public: withALine}},
	}, Ports: []ports.Port{
		{Port: 443, Declared: &ports.Declaration{Machine: "infra", Port: 443, URL: withALine}},
	}}
}

func TestThePortsAnotherMacAnsweredAreTakenInWithNoAddressAsItWroteIt(t *testing.T) {
	got := answered("mac-mini", map[string]ports.MacPorts{"mac-mini": hostile()})
	if got.Name != "mac-mini" || got.ThisMac || !got.Reachable {
		t.Errorf("the mini's ports are taken in as %q, This Mac's %v, reachable %v: want the mini's, by the name it was asked at", got.Name, got.ThisMac, got.Reachable)
	}
	if urls := got.Shared[0].URLs; urls.Local != "" || urls.Public != "" {
		t.Errorf("the mini's share is taken in with the address it wrote, a line after it: %q", urls)
	}
	if link := got.Ports[0].Declared.URL; link != "" {
		t.Errorf("the mini's declared port is taken in with the link it wrote, a line after it: %q", link)
	}
}
