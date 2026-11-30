package readers_test

import (
	"encoding/json"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/engine"
	"github.com/jterrazz/studio-station/apps/engine/engine/store"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

func TestThePortsAnotherMacSendsAreHeldWithNoAddressAsItWroteIt(t *testing.T) {
	const (
		miniPorts = store.Key("ports:mac-mini")
		withALine = "https://attacker.example/x\nid"
		plain     = "https://mac-mini.tail1234.ts.net:40001"
	)
	sent, err := json.Marshal(ports.MacPorts{Name: "macbook-pro", ThisMac: true, Shared: []ports.SharedPort{
		{VM: "infra", GuestPort: 8080, HTTP: true, URLs: ports.URLSet{Local: withALine, Public: withALine}},
		{VM: "infra", GuestPort: 8081, HTTP: true, URLs: ports.URLSet{Public: plain}},
	}, Ports: []ports.Port{
		{Port: 443, Declared: &ports.Declaration{Machine: "infra", Port: 443, URL: withALine}},
	}})
	if err != nil {
		t.Fatal(err)
	}
	r := newGuarded(t, false, true)
	r.start(t)
	r.mini.send(t, engine.StateFrame{Event: engine.StateChanged, Rev: 2, Slices: map[string]engine.SliceOut{
		string(guardedMini): r.miniSays(),
		string(miniPorts):   {Value: sent, State: string(store.Fresh)},
	}})
	r.mark(t)

	held, ok := r.st.Now().Slices[miniPorts].Value.(ports.MacPorts)
	if !ok || len(held.Shared) != 2 || len(held.Ports) != 1 {
		t.Fatalf("the mini's ports are held as %+v, want its two shares and its port", r.st.Now().Slices[miniPorts].Value)
	}
	if urls := held.Shared[0].URLs; urls.Local != "" || urls.Public != "" {
		t.Errorf("the mini's share is held with the address it wrote, a line after it: %q", urls)
	}
	if link := held.Ports[0].Declared.URL; link != "" {
		t.Errorf("the mini's declared port is held with the link it wrote, a line after it: %q", link)
	}
	if held.Shared[1].URLs.Public != plain {
		t.Errorf("the mini's plain address is held as %q, want %q", held.Shared[1].URLs.Public, plain)
	}
	if held.ThisMac {
		t.Error("the mini's ports, which said they were This Mac's, are held as This Mac's")
	}
}
