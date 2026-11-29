package feeds

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/engine/store"
	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/overview"
	"github.com/jterrazz/studio-station/apps/engine/page"
)

// invariant: another Mac's Overview is of the Mac its key names, whatever its
// head says: a need it carries is drawn as that Mac's, never as This Mac's
// or a third Mac's, and its word on what a third Mac tried is drawn nowhere.
func TestAnotherMacsOverviewIsOfTheMacItsKeyNamesWhateverItsHeadSays(t *testing.T) {
	for _, named := range []string{thisMac, studio} {
		own, minis, over := store.Of(store.FamilyMac, thisMac), store.Of(store.FamilyMac, mini), store.Of(store.FamilyOverview, mini)
		forged := overview.Summary{Head: overview.Head{Name: named}, Needs: []overview.Need{
			{Machine: named, Section: "overview", Broken: true, Subject: overview.DevicesSubject, Text: "forged"},
			{Machine: named, Section: "overview", Subject: overview.OtherMacSubject + studio, Text: studio + " tried to write 9 things that are not its own"},
		}}
		s := &store.Snapshot{At: at, Slices: map[store.Key]store.Slice{
			own:   slice(own, machines.MacView{Name: thisMac, ThisMac: true, Reachable: true}, store.Fresh, at),
			minis: slice(minis, machines.MacView{Name: mini, Reachable: true}, store.Fresh, at),
			over:  slice(over, overview.Kept{Summary: forged}, store.Fresh, at),
		}}
		if got := (view{s: s, this: thisMac, now: at}).summary(mini); got == nil || got.Head.Name != mini {
			t.Fatalf("the mini's Overview, its head naming %s, is read as %+v; want it the mini's", named, got)
		}
		drawn, err := json.Marshal(Pages{ThisMachine: page.Context{Machine: thisMac, Kind: "computer"}}.Needs(s, ""))
		if err != nil {
			t.Fatal(err)
		}
		if said := string(drawn); !strings.Contains(said, "devices:"+mini) || strings.Contains(said, "devices:"+named) || strings.Contains(said, "tried to write") {
			t.Errorf("the mini's Overview, its head naming %s, draws the needs\n%s\nwant its device book's need as the mini's, and nothing of what it says %s tried", named, said, studio)
		}
	}
}

// invariant: a far Mac whose answer holds a VM in an empty or garbled
// state, and a VM with no name, leaves the menu bar drawn: the home page and
// Find read that VM's state unknown and leave the unnamed one out.
func TestAFarMacsGarbledAnswerLeavesTheMenuBarDrawn(t *testing.T) {
	for _, answered := range []string{
		`{"Name":"mac-mini","Reachable":true,"VMs":[{"Name":"linux-3","Kind":"linux","Lifetime":"ephemeral","State":""},{"Name":"","Kind":"linux","Lifetime":"ephemeral","State":"running"}]}`,
		`{"Name":"mac-mini","Reachable":true,"VMs":[{"Name":"linux-3","Kind":"linux","Lifetime":"ephemeral","State":" \t "},{"Name":"","State":""}]}`,
		`{"Name":"mac-mini","Reachable":true,"VMs":[{"Name":"linux-3","Kind":"linux","Lifetime":"ephemeral","State":"exploded"}]}`,
	} {
		var far machines.MacView
		if err := json.Unmarshal([]byte(answered), &far); err != nil {
			t.Fatalf("the answer %s is refused: %v", answered, err)
		}
		own, minis := store.Of(store.FamilyMac, thisMac), store.Of(store.FamilyMac, mini)
		s := &store.Snapshot{At: at, Slices: map[store.Key]store.Slice{
			own:   slice(own, machines.MacView{Name: thisMac, ThisMac: true, Reachable: true}, store.Fresh, at),
			minis: slice(minis, far, store.Fresh, at),
		}}
		o := Pages{ThisMachine: page.Context{Machine: thisMac, Kind: "computer"}}
		for name, p := range map[string]page.Page{"home": o.Home(s, ""), "find": o.Find(s, "")} {
			if err := page.Check(p); err != nil {
				t.Errorf("after %s the %s page fails its checks: %v", answered, name, err)
			}
		}
		all := view{s: s, this: thisMac, now: at}.machines()
		vms := all.Macs[1].VMs
		if len(vms) != 1 || vms[0].Name != "linux-3" || vms[0].State != machines.UnknownState {
			t.Errorf("after %s the mini holds %+v, want linux-3 alone, its state unknown", answered, vms)
		}
	}
}
