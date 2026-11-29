package feeds

import (
	"encoding/json"
	"slices"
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

// invariant: the window's view of another Mac's Overview is of that Mac, as
// the pages draw it: its head names the key's machine, and a need's machine
// and the machine its gesture runs at are that Mac or a VM it lists, never
// This Mac, a VM of This Mac or a third Mac. This Mac's own Overview is as
// its reader wrote it.
func TestTheViewOfAnotherMacsOverviewNamesAndAimsAtThatMacAlone(t *testing.T) {
	need := func(machine, on string) overview.Need {
		return overview.Need{Machine: machine, On: on, Call: "machines.delete", Section: "overview", Subject: machine + "/" + on, Text: "forged"}
	}
	own, minis := store.Of(store.FamilyMac, thisMac), store.Of(store.FamilyMac, mini)
	put := func(s *store.Snapshot, name, head string, needs ...overview.Need) {
		k := store.Of(store.FamilyOverview, name)
		s.Slices[k] = slice(k, overview.Kept{Summary: overview.Summary{Head: overview.Head{Name: head}, Needs: needs}}, store.Fresh, at)
	}
	s := &store.Snapshot{At: at, Slices: map[store.Key]store.Slice{
		own:   slice(own, machines.MacView{Name: thisMac, ThisMac: true, Reachable: true, VMs: []machines.VM{{Name: "linux-1"}}}, store.Fresh, at),
		minis: slice(minis, machines.MacView{Name: mini, Reachable: true, VMs: []machines.VM{{Name: "mini-vm"}}}, store.Fresh, at),
	}}
	put(s, mini, thisMac, need(thisMac, thisMac), need("linux-1", "linux-1"), need(studio, studio), need("mini-vm", mini), need(mini, ""))
	put(s, "mini-vm", thisMac, need("mini-vm", thisMac), need("mini-vm", mini))
	put(s, thisMac, thisMac, need("linux-1", thisMac), need(thisMac, mini))
	views := Pages{ThisMachine: page.Context{Machine: thisMac, Kind: "mac"}}.Project(s, func(string) bool { return true })
	for name, want := range map[string][]string{
		viewOverviewOf + mini:      {mini, mini + ">" + mini, mini + ">" + mini, mini + ">" + mini, "mini-vm>" + mini, mini + ">"},
		viewOverviewOf + "mini-vm": {"mini-vm", "mini-vm>mini-vm", "mini-vm>" + mini},
		ViewOverview:               {thisMac, "linux-1>" + thisMac, thisMac + ">" + mini},
	} {
		view, ok := views[name].Value.(OverviewView)
		if !ok {
			t.Fatalf("no view %s", name)
		}
		got := make([]string, 0, 1+len(view.Summary.Needs))
		got = append(got, view.Summary.Head.Name)
		for _, n := range view.Summary.Needs {
			got = append(got, n.Machine+">"+n.On)
		}
		if !slices.Equal(got, want) {
			t.Errorf("%s names its head and aims its needs (machine>on) as\n  %q\nwant\n  %q", name, got, want)
		}
	}
	if kept, ok := s.Slices[store.Of(store.FamilyOverview, mini)].Value.(overview.Kept); !ok || kept.Summary.Head.Name != thisMac || kept.Summary.Needs[0].Machine != thisMac {
		t.Errorf("the snapshot's own value moved: %+v", kept.Summary)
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
