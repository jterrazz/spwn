package menubar

import (
	"slices"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/core/section"
	"github.com/jterrazz/studio-station/apps/engine/overview"
	"github.com/jterrazz/studio-station/apps/engine/page"
)

func TestALineAnotherMacReportedIsWordsOfItsRowAndNoVerbCopiesIt(t *testing.T) {
	const line = "station background remove com.example.socket"
	r := needsFleet()
	r.Overviews[1] = overview.Summary{Head: overview.Head{Name: needsMini, Kind: machine.Computer}, Needs: []overview.Need{
		{Section: section.Background, Subject: "com.example.socket", Broken: true, Text: "com.example.socket is failing, last exit 78", Theirs: line},
	}}
	here := page.Context{Machine: needsPro, Kind: "computer"}
	for _, of := range []string{"", needsMini} {
		for _, a := range NeedsPage(r, of, here).Actions {
			if a.Run != nil && a.Run.Copy == line {
				t.Errorf("the needs page of %q copies the mini's line by %q", of, a.Label)
			}
		}
	}
	_, upkeep := needsOf(r, needsPro)
	i := slices.IndexFunc(upkeep, func(n Need) bool { return len(n.Scope) > 0 && n.Scope[0] == needsMini })
	if i < 0 || upkeep[i].Own != nil || !slices.Contains(upkeep[i].Detail, "fix it on mac-mini: "+line) {
		t.Errorf("the mini's upkeep is %+v, want its line said as the mini's to run and no verb of its own", upkeep)
	}
}
