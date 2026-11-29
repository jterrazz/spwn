package home_test

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/overview"
	"github.com/jterrazz/studio-station/apps/engine/page"
	"github.com/jterrazz/studio-station/apps/engine/pages/home"
)

func TestALineAnotherMachineReportedPrintsAsThatMachinesToRun(t *testing.T) {
	const self, line = "macbook-pro", "station devices"
	s := overview.Summary{Head: overview.Head{Name: "mac-mini", Kind: "computer"}, Needs: []overview.Need{
		{Machine: "mac-mini", Subject: "devices", Text: "Device book changed", Theirs: line},
	}}
	p := home.Summary(s, page.Context{Machine: self, Kind: "computer"}, []string{self}, true)
	var fixes []string
	for _, sec := range p.Sections {
		if sec.ID != "needs-you" {
			continue
		}
		for _, it := range sec.Items {
			if it.Row != nil && len(it.Row.Cells) > 0 {
				fixes = append(fixes, it.Row.Cells[0].Text)
			}
		}
	}
	if len(fixes) != 1 || fixes[0] != "on that machine: "+line {
		t.Errorf("the reported need's fix prints as %q, want the line said as that machine's, never bare", fixes)
	}
}
