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
