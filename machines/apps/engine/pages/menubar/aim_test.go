package menubar

import (
	"slices"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/page"
)

func TestACommandOfAnotherMacsVMNamesItByItsAddress(t *testing.T) {
	// invariant: the menu bar runs a terminal's words on This Mac as they
	// are, so the words alone say which machine. With `dev` on both Macs,
	// the page of `dev.sam-mac-mini` opens its terminal, shows its log and
	// copies its ssh line by that address, and This Mac's `dev` by its bare
	// name: a bare `dev` there would be This Mac's.
	asks := func(string, machine.Kind, ...string) string { return LevelYesNo }
	for name, want := range map[string]string{"dev": "dev", "dev.sam-mac-mini": "dev.sam-mac-mini"} {
		seen := map[string]int{}
		line, err := catalog.SSHCommand("", want)
		if err != nil {
			t.Fatal(err)
		}
		for _, lifetime := range []model.Lifetime{model.Persistent, model.AlwaysOn} {
			vm := model.VM{Name: "dev", Lifetime: lifetime, State: model.Running}
			down := vm
			down.Standing = model.StandingDown
			for _, held := range []model.VM{vm, down} {
				all := &model.AllMachines{Macs: []model.MacView{
					{Name: "sam-mac-mini", User: "sam", Reachable: true, VMs: []model.VM{held}},
					{Name: "macbook", User: "sam", ThisMac: true, Reachable: true, VMs: []model.VM{held}},
				}}
				p := MachinePage(Machine{Name: name, All: all, Asks: asks})
				for _, a := range p.Actions {
					switch {
					case a.Run == nil:
					case a.Run.Terminal && a.ID == ActionLog:
						seen["log"]++
						if got := a.Run.Argv; !slices.Equal(got, []string{"machines", "log", want}) {
							t.Errorf("the log of %s runs %q; want machines log %s", name, got, want)
						}
					case a.Run.Terminal:
						seen["terminal"]++
						if got := a.Run.Argv; !slices.Equal(got, []string{"--on", want}) {
							t.Errorf("%s of %s runs %q; want --on %s", a.ID, name, got, want)
						}
					case strings.HasPrefix(a.ID, ActionCopySSH) || strings.HasSuffix(a.ID, ActionCopySSH):
						seen["copy"]++
						if a.Run.Copy != line {
							t.Errorf("%s of %s copies %q; want %q", a.ID, name, a.Run.Copy, line)
						}
					}
				}
				if p.Footer != nil && p.Footer.Copy != nil {
					seen["footer"]++
					if p.Footer.Copy.Text != line {
						t.Errorf("the footer of %s copies %q; want %q", name, p.Footer.Copy.Text, line)
					}
				}
			}
		}
		for _, kind := range []string{"terminal", "log", "copy", "footer"} {
			if seen[kind] == 0 {
				t.Errorf("no page of %s carries a %s command, so none was read", name, kind)
			}
		}
	}
	other := model.MacView{Name: "sam-mac-mini"}
	if got := openIn(aimMac(other)).Run.Argv; !slices.Equal(got, []string{"--on", "sam-mac-mini"}) {
		t.Errorf("another Mac's terminal runs %q; want its whole name, which no VM of This Mac comes before by a short one", got)
	}
	if got := openIn(aimMac(model.MacView{Name: "macbook", ThisMac: true})).Run.Argv; len(got) != 0 {
		t.Errorf("This Mac's terminal runs %q; want station alone", got)
	}
	for _, a := range []page.Action{attachOf(other, model.VM{Name: "dev"}), attach(other, model.VM{Name: "dev"})} {
		if got := a.Run.Argv; !slices.Equal(got, []string{"--on", "dev.sam-mac-mini"}) {
			t.Errorf("%s of another Mac's dev runs %q; want its address", a.ID, got)
		}
	}
}
