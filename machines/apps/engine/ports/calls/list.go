package calls

import (
	"context"
	"errors"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/core/section"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

type ListIn struct {
	// value: every Mac's ports, each asked through its engine.
	AllMachines bool
	// value: the one machine whose ports are kept, a Mac or a VM, read
	// through every Mac; empty keeps all.
	Of string
}

var List = call.Call[Deps, ListIn, ports.Listing]{
	Name: "ports.list", Section: section.Ports, Where: call.AtTarget, Applies: ports.Applies,
	Run: func(ctx context.Context, d Deps, in ListIn, _ call.Progress) (ports.Listing, error) {
		allMachines, err := d.Ports.List(ctx, !in.AllMachines && in.Of == "")
		if _, inside := d.Ports.Placed(); err != nil || inside {
			return ports.Listing{AllMachines: allMachines, Verdict: ports.VerdictOf(allMachines)}, err
		}
		node, err := d.Tailnet.Status(ctx)
		l := ports.Listing{AllMachines: ports.OwnDevices(allMachines, node.Peers), Tailnet: node}
		if in.Of != "" {
			scope, held, refused := d.scope(ctx, in.Of)
			if refused != nil {
				return ports.Listing{}, refused
			}
			if held {
				l.AllMachines = ports.Of(l.AllMachines, scope)
			} else {
				l.AllMachines = ports.AllMachines{Schema: l.AllMachines.Schema}
			}
			if len(l.AllMachines.Macs) == 0 || !l.AllMachines.Macs[0].ThisMac {
				l.Tailnet = ports.Status{}
			}
		}
		l.Verdict = ports.VerdictOf(l.AllMachines)
		return l, err
	},
	Afar: func(out ports.Listing, from call.Reporter) ports.Listing {
		// invariant: a listing another computer answered is built here as
		// the ports of the machine that was asked, on every surface that
		// asked for it: no field of it is handed on as that computer wrote it.
		return out.Reported(from.Machine)
	},
}

func (d Deps) scope(ctx context.Context, of string) (scope ports.Scope, held bool, err error) {
	// invariant: the machine `Of` names is an address, resolved by the one
	// Resolver `--on` goes through and nowhere else: this Mac's VM before a
	// Mac's short name, `<vm>.<mac>` that Mac's alone. A name no machine
	// bears lists nothing; a name two Macs hold, or one that cannot be
	// checked, is the resolution's refusal and never a guess.
	at, err := machine.ParseAddress(of)
	if err != nil {
		return ports.Scope{}, false, err
	}
	t, err := d.Resolve(ctx, at)
	var refused *fail.Error
	if errors.As(err, &refused) && (refused.Code == call.NoSuchVM || refused.Code == call.NotAVM) {
		return ports.Scope{}, false, nil
	}
	if err != nil {
		return ports.Scope{}, false, err
	}
	own := t.Row() == call.ThisMachine || t.Row() == call.OwnVM
	return ports.Scope{VM: t.VM(), Computer: t.Computer(), ThisComputer: own}, true, nil
}
