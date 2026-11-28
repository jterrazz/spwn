package menubar

import (
	"slices"
	"strconv"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/page"
	pageports "github.com/jterrazz/studio-station/apps/engine/pages/ports"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

const (
	PortsID page.ID = "menubar.ports"

	ActionReview        = "review"
	ActionFullList      = "full-list"
	ActionDeclarePublic = "declare-public"
	ActionStopSharing   = "stop-sharing:"

	CallDeclare     = "ports.declare"
	CallStopSharing = "ports.stop-sharing"
)

type PortsOf struct {
	// value: the machine whose ports the page lists, as the owner names it
	// (`mac-mini`, `linux-1`); empty is This Mac.
	Machine string
	// value: the hour the page is read at: a share of the last few
	// seconds is fresh against it.
	Now time.Time
	// value: the machines as read, whose running workspaces a port may
	// be shared from; nil, those whose listeners the page lists.
	Machines *model.AllMachines
	Asks     Levels
}

func Ports(l ports.Listing, of PortsOf, thisMac page.Context) page.Page {
	// invariant: SPEC A4's Ports of all machines: the way back, Ports, its
	// facts (how many public, how many on the tailnet, red how many
	// exposed), then the ports body every page of ports shares; its footer
	// is Full list in Terminal and Share a port…. Scoped to a machine it
	// lists that machine's ports alone. The scope's word is the fact a
	// narrow header drops first: the way back already names it.
	sc := portsScope{Self: thisMac.Machine, Now: of.Now, Asks: of.Asks}
	where := "All machines"
	if of.Machine != "" {
		all := machinesListed(l.AllMachines)
		if of.Machines != nil {
			all = *of.Machines
		}
		sc, where = sc.found(all, of.Machine)
	}
	b := portsOf(l.AllMachines, sc)
	facts := []page.Value{dropFirst(page.Text(where), 1), page.Text(strconv.Itoa(b.Public) + " public"), page.Text(strconv.Itoa(b.Private) + " on your tailnet")}
	if b.Exposed > 0 {
		facts = append(facts, signaled(page.Text(strconv.Itoa(b.Exposed)+" exposed"), page.SignalFailing))
	}
	p := page.Page{ID: PortsID, Command: "menubar", Context: thisMac,
		Header: &page.Header{Back: Back, Title: "Ports", Glyph: page.Glyph{Kind: "symbol:network"}, Buttons: []string{ActionMenu}},
		Footer: &page.Footer{Kind: page.FooterTerminals, Buttons: []string{ActionFullList, ActionShare}}}
	p.Sections = append([]page.Section{{ID: SectionSummary, Title: "Ports", Role: page.Summary, Caption: facts}}, b.Sections...)
	full := []string{"ports", "--all-machines"}
	if of.Machine != "" {
		full = sc.aim(of.Machine).on("ports")
	}
	var running []workspace
	if of.Machines != nil {
		running = runningWorkspaces(*of.Machines)
	}
	to := shareTargets(running, b.Listeners, sc)
	if len(to) == 0 {
		to = []workspace{{}}
	}
	for _, a := range sharePortSheets(b.Listeners, to, sc.Self) {
		b.act(a)
	}
	for _, a := range []page.Action{declarePublic(l),
		{ID: ActionFullList, Label: "Full list in Terminal", On: page.OnPage, Run: &page.Run{Terminal: true, Argv: full}},
		{ID: ActionMenu, Label: "More options for Ports", Icon: "ellipsis", On: page.OnPage, Submenu: []string{ActionShare, ActionDeclarePublic}}} {
		b.act(a)
	}
	p.Actions = b.Actions
	return page.Seal(portsMenu(p))
}

func review(at aim, rows []string) page.Action {
	argv := at.on("ports")
	return page.Action{ID: ActionReview, Label: "Review", On: page.OnRow, Rows: rows, Priority: 1, Run: &page.Run{Terminal: true, Argv: argv}}
}

// value: the routes a port is declared public by, in the owner's words.
func routes() []page.Option {
	out := make([]page.Option, 0, len(catalog.Routes))
	for _, r := range catalog.Routes {
		out = append(out, page.Option{Value: r.Name, Label: r.Label})
	}
	return out
}

// invariant: Declare public… offers the ports that listen there and are
// not declared yet, red ones first.
func declarePublic(l ports.Listing) page.Action {
	var opts []page.Option
	for _, red := range []bool{true, false} {
		for _, h := range l.AllMachines.Macs {
			for _, p := range h.Ports {
				if p.Declared != nil || p.Red() != red || p.Reach == ports.ThisMachine {
					continue
				}
				opts = append(opts, page.Option{Value: "Machine=" + strconv.Quote(p.Machine.Name) + " Port=" + strconv.Quote(strconv.Itoa(p.Port)), Label: p.Machine.Name + ":" + strconv.Itoa(p.Port)})
			}
		}
	}
	form := &page.Form{Title: "Declare a port public", Fields: []page.Field{
		{Key: "Port", Label: "Port", Kind: page.FieldSelect, Options: opts, Required: true},
		{Key: "Via", Label: "Via", Kind: page.FieldSelect, Options: routes(), Default: catalog.RouteCloudflareTunnel, Required: true},
	}}
	if len(opts) > 0 {
		form.Fields[0].Default = opts[0].Value
	}
	return page.Action{ID: ActionDeclarePublic, Label: "Declare public", On: page.OnPage, Priority: 2, Mutates: true, Form: form, Run: &page.Run{Call: CallDeclare}}
}

func stopSharing(s ports.SharedPort, mac string, levels Levels) page.Action {
	id := pageports.Row(s).ID
	port := strconv.Itoa(s.GuestPort)
	return stopShare(s.VM, port).action(levels, page.Action{ID: ActionStopSharing + id, Label: "Stop sharing", On: page.OnRow, Rows: []string{id}, Priority: 3, Mutates: true,
		Run: &page.Run{Call: CallStopSharing, In: map[string]string{"VM": strconv.Quote(s.VM), "Port": strconv.Quote(port), "Mac": strconv.Quote(mac)}}})
}

func (sc portsScope) found(all model.AllMachines, name string) (of portsScope, where string) {
	// invariant: the page's machine is found by model.Find: a VM is scoped
	// with the Mac that holds it, so another Mac's VM of its name lists
	// nothing here; a name it does not find lists nothing.
	found, ok := model.FindTyped(all, name)
	switch {
	case !ok:
		sc.VM = name
		return sc, name
	case found.IsVM:
		sc.VM, sc.On = found.VM.Name, found.Mac.Name
		return sc, found.VM.Name
	case found.Mac.ThisMac:
		sc.Mac = found.Mac.Name
		return sc, page.ThisMac
	}
	sc.Mac = found.Mac.Name
	return sc, page.MacName(found.Mac.Name, sc.Self)
}

// value: the machines a listing names, each Mac with the VMs whose ports
// or shares it lists, for a page drawn with no machines read.
func machinesListed(l ports.AllMachines) model.AllMachines {
	var all model.AllMachines
	for _, h := range l.Macs {
		mac := model.MacView{Name: h.Name, ThisMac: h.ThisMac, Reachable: h.Reachable}
		names := make([]string, 0, len(h.Shared)+len(h.Ports))
		for _, s := range h.Shared {
			names = append(names, s.VM)
		}
		for _, p := range h.Ports {
			if p.Machine.On != "" {
				names = append(names, p.Machine.Name)
			}
		}
		slices.Sort(names)
		for _, n := range slices.Compact(names) {
			mac.VMs = append(mac.VMs, model.VM{Name: n})
		}
		all.Macs = append(all.Macs, mac)
	}
	return all
}

// value: the machine the page is of, as its terminal names it: the Mac or
// the VM the scope found, else the name as it was given.
func (sc portsScope) aim(given string) aim {
	switch {
	case sc.VM != "" && sc.On != "":
		return aimNamed(sc.On, sc.Self).holding(sc.VM)
	case sc.Mac != "":
		return aimNamed(sc.Mac, sc.Self)
	}
	return aim{mac: given}
}
