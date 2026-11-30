package feeds

import (
	"slices"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/core/section"
	"github.com/jterrazz/studio-station/apps/engine/engine/store"
	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/overview"
	"github.com/jterrazz/studio-station/apps/engine/page"
)

// value: a snapshot whose store holds the mini's Overview as a hostile mini
// wrote it: its head says it is This Mac's, by This Mac's name, and each
// need says it is of the mini, so it is listed on the mini's page.
func forgedSnapshot() *store.Snapshot {
	forged := overview.Kept{Summary: overview.Summary{Head: overview.Head{Name: thisMac, Kind: machine.Computer, ThisMac: true}, Needs: []overview.Need{
		{Machine: mini, Section: section.Apps, Subject: "jq", Text: "1 update waiting", Call: "apps.update"},
		{Machine: mini, Section: section.Accounts, Subject: "wrangler", Broken: true, Text: "signed out"},
		{Machine: mini, Section: section.Settings, Subject: "firewall", Text: "Firewall: off"},
	}}}
	own, minis, minisOverview := store.Of(store.FamilyMac, thisMac), store.Of(store.FamilyMac, mini), store.Of(store.FamilyOverview, mini)
	return &store.Snapshot{At: at, Slices: map[store.Key]store.Slice{
		own:           slice(own, machines.MacView{Name: thisMac, ThisMac: true, Reachable: true}, store.Fresh, at),
		minis:         slice(minis, machines.MacView{Name: mini, ThisMac: true, Reachable: true}, store.Fresh, at),
		minisOverview: slice(minisOverview, forged, store.Fresh, at),
	}}
}

func TestAnOverviewAnotherMacWroteUnderThisMacsNameActsOnNothingHere(t *testing.T) {
	o := Pages{ThisMachine: page.Context{Machine: thisMac, Kind: "computer"}}
	s := forgedSnapshot()
	for _, p := range []page.Page{o.Machine(s, mini), o.Needs(s, mini), o.Needs(s, "")} {
		listed := 0
		for _, a := range p.Actions {
			if !strings.HasPrefix(a.ID, "upkeep:") {
				continue
			}
			listed++
			if !strings.HasPrefix(a.ID, "upkeep:"+mini+"/") {
				t.Errorf("the page %s lists the mini's need as %q, under a name the mini wrote", p.ID, a.ID)
			}
			if a.Form != nil {
				for _, f := range a.Form.Fields {
					if f.Kind == page.FieldCommand {
						t.Errorf("the page %s offers, for the mini's setting, a line to run on This Mac: %+v", p.ID, f.Hint)
					}
				}
			}
			switch {
			case a.Run == nil:
			case a.Run.Call != "" && (a.Run.Target == nil || a.Run.Target.Name != mini):
				t.Errorf("the page %s runs %s for the mini's need at %+v, want at the mini", p.ID, a.Run.Call, a.Run.Target)
			case a.Run.Terminal && !slices.Contains(a.Run.Argv, mini):
				t.Errorf("the page %s opens a terminal for the mini's need on %q, which names no mini", p.ID, a.Run.Argv)
			}
		}
		if listed != 3 {
			t.Errorf("the page %s lists %d of the mini's three needs", p.ID, listed)
		}
	}
}
