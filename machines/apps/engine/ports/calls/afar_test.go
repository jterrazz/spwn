package calls

import (
	"encoding/json"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

func TestAListingAnotherComputerAnsweredIsAReportedOne(t *testing.T) {
	if List.Afar == nil {
		t.Fatal("ports.list keeps an answer from another computer whole")
	}
	answer := ports.Listing{AllMachines: ports.AllMachines{Macs: []ports.MacPorts{hostile()}}}
	got := List.Afar(answer, call.Reporter{Computer: "mac-mini", Machine: "mac-mini"})
	if m := got.AllMachines.Macs[0]; m.ThisMac || m.Shared[0].URLs.Public != "" || m.Ports[0].Declared.URL != "" {
		t.Errorf("the answer's ports are kept as written: %+v", m)
	}

	hearsay := ports.Listing{AllMachines: ports.AllMachines{Macs: []ports.MacPorts{hostile(), {Name: "macbook-pro", Ports: []ports.Port{{Port: 22}}}}},
		Tailnet: ports.Status{State: "ok", CLI: "/tmp/x", DNSName: "a b", Peers: []ports.Node{{Name: "macbook-pro"}}}}
	told := List.Afar(hearsay, call.Reporter{Computer: "mac-mini", Machine: "mac-mini"})
	if macs := told.AllMachines.Macs; len(macs) != 1 || macs[0].Name != "mac-mini" {
		t.Errorf("an answer from the mini is held as the ports of %+v: want the mini's own alone, under the name it was asked at", macs)
	}
	if n := told.Tailnet; n.State != "ok" || n.CLI != "" || n.DNSName != "" || n.Peers != nil {
		t.Errorf("the answer's node is kept as written, its client path and its peers with it: %+v", n)
	}

	keep := call.Bind(List, Deps{}).Meta().Afar
	if keep == nil {
		t.Fatal("ports.list, bound, hands the Router nothing to keep an answer from another computer by")
	}
	sent, err := json.Marshal(answer)
	if err != nil {
		t.Fatal(err)
	}
	kept, err := keep(sent, call.Reporter{Computer: "mac-mini", Machine: "mac-mini"})
	if err != nil {
		t.Fatal(err)
	}
	var read ports.Listing
	if err := json.Unmarshal(kept, &read); err != nil {
		t.Fatal(err)
	}
	if m := read.AllMachines.Macs[0]; m.ThisMac || m.Shared[0].URLs.Public != "" || m.Shared[0].URLs.Local != "" || m.Ports[0].Declared.URL != "" {
		t.Errorf("the answer the Router hands on keeps the ports as written: %+v", m)
	}
}
