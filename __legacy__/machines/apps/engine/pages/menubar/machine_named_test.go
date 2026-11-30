package menubar

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/page"
)

func TestAMachinePagesGesturesAreAimedAtTheMachineItsNameFinds(t *testing.T) {
	// invariant: a machine's page is the one model.Find gives for its name,
	// and its Stop is aimed at that machine's Mac: `mini`, a VM of This Mac
	// beside the Mac `sam-mac-mini` listed before it, is the VM; `web`, on
	// both Macs, is This Mac's, and `web.sam-mac-mini` the other Mac's, each
	// row of that name opening its own.
	vm := func(name string) model.VM {
		return model.VM{Name: name, Lifetime: model.Persistent, State: model.Running}
	}
	all := &model.AllMachines{Macs: []model.MacView{
		{Name: "sam-mac-mini", User: "sam", Reachable: true, VMs: []model.VM{vm("web")}},
		{Name: "macbook", User: "sam", ThisMac: true, Reachable: true, VMs: []model.VM{vm("mini"), vm("web")}},
	}}
	asks := func(string, machine.Kind, ...string) string { return LevelYesNo }
	for name, want := range map[string][2]string{
		"mini":             {"mini", ""},
		"web":              {"web", ""},
		"web.sam-mac-mini": {"web", "sam-mac-mini"},
	} {
		p := MachinePage(Machine{Name: name, All: all, Asks: asks})
		if p.Error != nil || p.Context.Machine != want[0] {
			t.Errorf("the page of %q is of %q (error %v); want %q", name, p.Context.Machine, p.Error, want[0])
			continue
		}
		stops := 0
		for _, a := range p.Actions {
			if a.ID != ActionStop || a.Run == nil {
				continue
			}
			stops++
			aimed := ""
			if a.Run.Target != nil {
				aimed = a.Run.Target.Name
			}
			if aimed != want[1] {
				t.Errorf("the Stop of %q is aimed at %q; want %q", name, aimed, want[1])
			}
		}
		if stops != 1 {
			t.Errorf("the page of %q has %d Stop; want one", name, stops)
		}
	}
	for _, h := range all.Macs {
		row := macOverview{m: Machine{All: all, Asks: asks}, h: h}.vmRow(vm("web"))
		if want := page.ID(string(MachineID) + ":" + model.AddressOf(h, "web")); row.Nav != want {
			t.Errorf("the row of web on %s opens %q; want %q", h.Name, row.Nav, want)
		}
	}
}
