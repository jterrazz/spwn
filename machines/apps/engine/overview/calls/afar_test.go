package calls

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/overview"
)

func TestAnOverviewAnotherComputerAnsweredIsAReportedOneWhoseCallsRunWhereItMaySpeak(t *testing.T) {
	const line = "station devices"
	answered := ReadOut{Summary: overview.Summary{Head: overview.Head{Name: "macbook-pro", Kind: machine.Computer, ThisMac: true}, Needs: []overview.Need{
		{Machine: "macbook-pro", Subject: "devices", Text: "Device book changed", Command: line, InTerminal: true},
		{Machine: "macbook-pro", Subject: "linux-1", Text: "linux-1 was not created", Call: "machines.delete", Args: map[string]string{"VM": "linux-1"}, On: "macbook-pro", Confirm: "linux-1"},
		{Machine: "mac-mini", Subject: "jq", Text: "1 update", Call: "apps.update", Args: map[string]string{"Names": "jq"}, On: "mac-mini"},
	}}}
	if Read.Afar == nil {
		t.Fatal("overview.read keeps an answer from another computer whole")
	}
	got := Read.Afar(answered, call.Reporter{Computer: "mac-mini", Machine: "mac-mini", Theirs: func(name string) bool { return name == "mac-mini" }}).Summary
	if got.Head.Name != "mac-mini" || got.Head.ThisMac || got.By != "mac-mini" {
		t.Errorf("the answer's head, which said it was This Mac's by the name macbook-pro, is kept as %+v reported by %q: want the machine the Router addressed, never This Mac", got.Head, got.By)
	}
	if n := got.Needs[0]; n.Command != "" || n.InTerminal || n.Theirs != line || n.By != "mac-mini" || n.Machine != "" {
		t.Errorf("the answer's line is kept as %+v, want its words alone, said by the mini and of no machine of This Mac", n)
	}
	if n := got.Needs[1]; n.Call != "" || n.On != "" || n.Args != nil || n.Confirm != "" {
		t.Errorf("a call aimed at macbook-pro is kept: %+v", n)
	}
	if n := got.Needs[2]; n.Call != "apps.update" || n.On != "mac-mini" {
		t.Errorf("a call that runs at the computer that answered is lost: %+v", n)
	}
}
