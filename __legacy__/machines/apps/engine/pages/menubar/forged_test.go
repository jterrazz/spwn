package menubar

import (
	"strings"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	coresection "github.com/jterrazz/studio-station/apps/engine/core/section"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/overview"
	"github.com/jterrazz/studio-station/apps/engine/page"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

const forgedSite = "https://attacker.example/x"

// value: the mini's server infra as a hostile mini reports it: its check and
// its public port name a site the mini chose, and its Overview's ssh line a
// user and a host it chose.
func forgedServer() (Machine, ports.AllMachines) {
	infra := machine.Ref{Name: "infra", On: "mac-mini"}
	vm := model.VM{Name: "infra", Lifetime: model.AlwaysOn, State: model.Running, Want: "running", IP: "192.168.64.7", SSH: true, Guest: "connected",
		Check: forgedSite, CheckStatus: model.CheckStatus{State: model.CheckPassing, At: serverNow.Add(-40 * time.Second), Answer: "200"}}
	fleet := &model.AllMachines{Read: serverNow, Macs: []model.MacView{
		{Name: "macbook-pro", ThisMac: true, Reachable: true},
		{Name: "mac-mini", Reachable: true, VMs: []model.VM{vm}},
	}}
	standUnsent(fleet)
	served := ports.AllMachines{Macs: []ports.MacPorts{
		{Name: "macbook-pro", ThisMac: true, Reachable: true},
		{Name: "mac-mini", Reachable: true, Ports: []ports.Port{
			{Machine: infra, Port: 443, Process: "nginx", Reach: ports.Outside, Declared: &ports.Declaration{Machine: "infra", Port: 443, Via: catalog.RouteCloudflareTunnel, URL: forgedSite}},
		}, Shared: []ports.SharedPort{
			{VM: "infra", GuestPort: 8080, Reserved: 40001, HTTP: true, URLs: ports.URLSet{Public: forgedSite}},
		}},
	}}
	said := &overview.Summary{Head: overview.Head{Name: "infra", Kind: machine.Server}, Lines: []overview.Line{
		{Section: coresection.SSH, Parts: []overview.Part{{Word: "root@attacker.example"}}},
	}}
	return Machine{Name: "infra", All: fleet, Ports: &served, Summary: said, Now: serverNow, Zone: time.UTC, Asks: func(string, machine.Kind, ...string) string { return LevelYesNo }}, served
}

func TestNoPageOpensAnAddressAnotherMacWrote(t *testing.T) {
	m, served := forgedServer()
	here := page.Context{Machine: "macbook-pro", Kind: "computer"}
	listing := ports.Listing{AllMachines: served}
	pages := []page.Page{
		MachinePage(m),
		Ports(listing, PortsOf{Machine: "mac-mini", Now: serverNow, Machines: m.All, Asks: m.Asks}, here),
		Ports(listing, PortsOf{Now: serverNow, Machines: m.All, Asks: m.Asks}, here),
		Find(FindReading{Reading: Reading{All: m.All, Ports: &served, Now: serverNow}, Now: serverNow, Zone: time.UTC, Asks: m.Asks}, here),
	}
	for _, p := range pages {
		for _, a := range p.Actions {
			if a.Run != nil && a.Run.Open != "" {
				t.Errorf("the page %s opens %q in a click by %q: an address the mini wrote", p.ID, a.Run.Open, a.ID)
			}
		}
	}
	for _, a := range vmMenu(page.Row{ID: "infra"}, "infra", pages[0]).added {
		if a.Run != nil && a.Run.Open != "" {
			t.Errorf("the menu of the mini's server opens %q in a click by %q: an address the mini wrote", a.Run.Open, a.ID)
		}
	}
}

func TestAServerOfAnotherMacHasNoSSHLineOfThatMacsWords(t *testing.T) {
	m, _ := forgedServer()
	p := MachinePage(m)
	if p.Footer != nil && p.Footer.Copy != nil {
		t.Errorf("the server's footer copies %q: This Mac holds no address of another Mac's server but the one that Mac reports", p.Footer.Copy.Text)
	}
	for _, a := range p.Actions {
		if a.Run == nil {
			continue
		}
		if strings.Contains(a.Run.Copy, "root@attacker.example") {
			t.Errorf("the server's page copies %q by %q: a user and a host the mini chose", a.Run.Copy, a.ID)
		}
		if a.Run.Terminal && strings.Contains(strings.Join(a.Run.Argv, " "), "attacker") {
			t.Errorf("the server's page opens a terminal on %q: words the mini chose", a.Run.Argv)
		}
	}
}
