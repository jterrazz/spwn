package feeds

import (
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/core/section"
	"github.com/jterrazz/studio-station/apps/engine/engine/store"
	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/overview"
	"github.com/jterrazz/studio-station/apps/engine/page"
)

const leftOver = "remove-it com.example.left-over"

// value: a snapshot whose store holds, of This Mac and of the mini, the same
// Overview: a background task left over, with the line that removes it. The
// mini's is held as its Mac wrote it, This Mac's name in its head included.
func leftOverSnapshot() *store.Snapshot {
	of := func(mac string) overview.Kept {
		return overview.Kept{Summary: overview.Summary{Head: overview.Head{Name: mac, Kind: machine.Computer, ThisMac: true}, Needs: []overview.Need{
			{Machine: mac, Section: section.Background, Subject: "com.example.left-over", Text: "A background task is left over", Command: leftOver},
		}}}
	}
	own, minis := store.Of(store.FamilyMac, thisMac), store.Of(store.FamilyMac, mini)
	ownOverview, minisOverview := store.Of(store.FamilyOverview, thisMac), store.Of(store.FamilyOverview, mini)
	return &store.Snapshot{At: at, Slices: map[store.Key]store.Slice{
		own:           slice(own, machines.MacView{Name: thisMac, ThisMac: true, Reachable: true}, store.Fresh, at),
		minis:         slice(minis, machines.MacView{Name: mini, ThisMac: true, Reachable: true}, store.Fresh, at),
		ownOverview:   slice(ownOverview, of(thisMac), store.Fresh, at),
		minisOverview: slice(minisOverview, of(mini), store.Fresh, at),
	}}
}

func copies(p page.Page) []string {
	var out []string
	for _, a := range p.Actions {
		if a.Run != nil && a.Run.Copy != "" {
			out = append(out, a.Run.Copy)
		}
	}
	return out
}

func TestTheMenuBarCopiesALineOfThisMacsNeedAndNeverOneAnotherMacReported(t *testing.T) {
	o := Pages{ThisMachine: page.Context{Machine: thisMac, Kind: "computer"}}
	s := leftOverSnapshot()
	if got := copies(o.Needs(s, thisMac)); len(got) != 1 || got[0] != leftOver {
		t.Errorf("This Mac's needs copy %q, want the line of its own need", got)
	}
	for _, p := range []page.Page{o.Needs(s, mini), o.Needs(s, ""), o.Home(s, ""), o.Find(s, "")} {
		for _, line := range copies(p) {
			if strings.Contains(line, leftOver) {
				t.Errorf("the page %s copies %q, a line the mini reported", p.ID, line)
			}
		}
	}
}
