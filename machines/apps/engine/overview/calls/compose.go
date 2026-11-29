package calls

import (
	"context"
	"errors"
	"slices"
	"time"

	accountscalls "github.com/jterrazz/studio-station/apps/engine/accounts/calls"
	activitycalls "github.com/jterrazz/studio-station/apps/engine/activity/calls"
	appscalls "github.com/jterrazz/studio-station/apps/engine/apps/calls"
	awakecalls "github.com/jterrazz/studio-station/apps/engine/awake/calls"
	backgroundcalls "github.com/jterrazz/studio-station/apps/engine/background/calls"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/finding"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/core/section"
	"github.com/jterrazz/studio-station/apps/engine/core/store"
	"github.com/jterrazz/studio-station/apps/engine/devices"
	diskcalls "github.com/jterrazz/studio-station/apps/engine/disk/calls"
	"github.com/jterrazz/studio-station/apps/engine/engine"
	enginecalls "github.com/jterrazz/studio-station/apps/engine/engine/calls"
	machinefilecalls "github.com/jterrazz/studio-station/apps/engine/machinefile/calls"
	"github.com/jterrazz/studio-station/apps/engine/machines"
	machinescalls "github.com/jterrazz/studio-station/apps/engine/machines/calls"
	"github.com/jterrazz/studio-station/apps/engine/overview"
	portscalls "github.com/jterrazz/studio-station/apps/engine/ports/calls"
	settingscalls "github.com/jterrazz/studio-station/apps/engine/settings/calls"
)

// value: the last nights as the Overview says them; a ledger an older
// station wrote holds every night until it is moved away, and says so.
func nightsOf(night machinefilecalls.Nightly, err error, now time.Time) overview.Nights {
	n := overview.NightOf(night.Night, night.Ran && err == nil, now)
	older, unreadable := (*store.OlderError)(nil), (*store.UnreadableError)(nil)
	if errors.As(err, &older) && errors.As(err, &unreadable) {
		n.Held, n.HeldFile = err.Error(), unreadable.Path
	}
	return n
}

type sectionRead func(ctx context.Context, r call.Router, self machine.Ref) (overview.Read, error)

// value: the read of each section an Overview has a line for, by its call
// (SSH is the door, by the machine's name).
func sectionReads(now time.Time) map[section.ID]sectionRead {
	thisMac := machine.Ref{}
	return map[section.ID]sectionRead{
		section.Activity: func(ctx context.Context, r call.Router, _ machine.Ref) (overview.Read, error) {
			out, err := call.Read(ctx, r, thisMac, activitycalls.Read, activitycalls.ReadIn{Quick: true}, nil)
			return overview.ActivityRead(out), err
		},
		section.Apps: func(ctx context.Context, r call.Router, self machine.Ref) (overview.Read, error) {
			out, err := call.Read(ctx, r, thisMac, appscalls.List, appscalls.ListIn{}, nil)
			// invariant: a machine whose station has no night (an older one)
			// reads its apps alone.
			night, nerr := call.Invoke(ctx, r, thisMac, machinefilecalls.LastNight, machinefilecalls.NightlyIn{}, nil)
			return overview.AppsRead(out, self, nightsOf(night, nerr, now)), err
		},
		section.Settings: func(ctx context.Context, r call.Router, self machine.Ref) (overview.Read, error) {
			out, err := call.Read(ctx, r, thisMac, settingscalls.List, settingscalls.ListIn{}, nil)
			return overview.SettingsRead(out, self), err
		},
		section.Disk: func(ctx context.Context, r call.Router, self machine.Ref) (overview.Read, error) {
			out, err := call.Read(ctx, r, thisMac, diskcalls.Read, diskcalls.ReadIn{}, nil)
			return overview.DiskRead(out, self), err
		},
		section.Ports: func(ctx context.Context, r call.Router, _ machine.Ref) (overview.Read, error) {
			out, err := call.Invoke(ctx, r, thisMac, portscalls.List, portscalls.ListIn{}, nil)
			return overview.PortsRead(out), err
		},
		section.Accounts: func(ctx context.Context, r call.Router, self machine.Ref) (overview.Read, error) {
			out, err := call.Read(ctx, r, thisMac, accountscalls.Programs, accountscalls.ProgramsIn{}, nil)
			return overview.AccountsRead(out, self), err
		},
		section.Background: func(ctx context.Context, r call.Router, self machine.Ref) (overview.Read, error) {
			out, err := call.Invoke(ctx, r, thisMac, backgroundcalls.List, backgroundcalls.ListIn{}, nil)
			return overview.BackgroundRead(out, self), err
		},
		section.Awake: func(ctx context.Context, r call.Router, self machine.Ref) (overview.Read, error) {
			out, err := call.Read(ctx, r, thisMac, awakecalls.Read, awakecalls.ReadIn{}, nil)
			return overview.AwakeRead(out, self), err
		},
		section.SSH: func(_ context.Context, _ call.Router, self machine.Ref) (overview.Read, error) {
			return overview.SSHRead(self), nil
		},
	}
}

type answer struct {
	id        section.ID
	read      overview.Read
	err       error
	all       *machines.AllMachines
	elsewhere *machines.RollUp
	readiness []overview.Check
}

func (r *Reader[Item]) Compose(ctx context.Context, elsewhere bool) <-chan overview.Summary {
	// invariant: overview.read owns no fact: every line is a section's own
	// read through the Router, in the one order of the machine's kind; the
	// first value has every line pending, each answer fills its own, and the
	// last is the whole Overview.
	kind := r.d.Kind
	// invariant: the head names this machine as every call does: its
	// registered name, else its hostname lowercased.
	registered, _ := r.d.Name.Get()
	head := overview.Head{Name: machines.ThisMacName(registered, r.d.ThisMac.DefaultName), Kind: kind, ThisMac: true}
	self := machine.Ref{Name: head.Name}
	if r.d.Meter != nil {
		if sample, err := r.d.Meter.Sample(ctx); err == nil && !sample.Boot.IsZero() {
			head.Up = sample.At.Sub(sample.Boot)
		}
	}
	var now time.Time
	if r.d.Clock != nil {
		now = r.d.Clock.Now()
	}
	reads := sectionReads(now)
	var ids []section.ID
	for _, id := range section.For(kind) {
		if _, ok := reads[id]; ok {
			ids = append(ids, id)
		}
	}
	var reading *engine.Reading
	if kind == machine.Computer {
		// invariant: the engine is read before the sections, so a section
		// that is the engine's reads it already answering, or says it waits.
		if out, err := call.Invoke(ctx, r.d.Calls, machine.Ref{}, enginecalls.Read, enginecalls.ReadIn{}, nil); err == nil {
			reading = &out
		}
	}
	asked := elsewhere && kind == machine.Computer
	left := len(ids)
	if kind == machine.Computer {
		left += 2
	}
	if asked {
		left++
	}
	// invariant: one slot per sender, so a Compose the caller leaves strands none.
	answers := make(chan answer, left)
	for _, id := range ids {
		go func() {
			read, err := reads[id](ctx, r.d.Calls, self)
			answers <- answer{id: id, read: read, err: err}
		}()
	}
	if kind == machine.Computer {
		go func() {
			out, err := call.Read(ctx, r.d.Calls, machine.Ref{}, machinescalls.List, machinescalls.ListIn{ThisMac: true, Unwritten: true}, nil)
			if err != nil {
				answers <- answer{err: err}
				return
			}
			answers <- answer{all: &out.All}
		}()
		if asked {
			go func() {
				// invariant: only the final fleet is judged: a partial one
				// leaves out the Macs not yet heard, which would read as fine.
				out, err := call.Read(ctx, r.d.Calls, machine.Ref{}, machinescalls.List, machinescalls.ListIn{Unwritten: true}, nil)
				if err != nil {
					answers <- answer{err: err}
					return
				}
				others := slices.DeleteFunc(slices.Clone(out.All.Macs), func(h machines.MacView) bool { return h.ThisMac })
				roll := machines.RollUpOf(others)
				answers <- answer{elsewhere: &roll}
			}()
		}
		go func() { answers <- answer{readiness: r.readiness(ctx)} }()
	}
	out := make(chan overview.Summary)
	go func() {
		defer close(out)
		got := map[section.ID]answer{}
		var all *machines.AllMachines
		// invariant: the other Macs not asked are the zero roll-up (today's
		// wording), asked and not yet read are nil, then their roll-up.
		var others *machines.RollUp
		if !asked {
			others = &machines.RollUp{}
		}
		var readiness []overview.Check
		send := func() bool {
			sum := summarize(head, ids, got, reading, all, others, r.d.Refused)
			sum.Readiness, sum.Read = readiness, now
			select {
			case out <- sum:
				return true
			case <-ctx.Done():
				return false
			}
		}
		if !send() {
			return
		}
		for ; left > 0; left-- {
			var a answer
			select {
			case a = <-answers:
			case <-ctx.Done():
				return
			}
			switch {
			case a.all != nil:
				all = a.all
			case a.elsewhere != nil:
				others = a.elsewhere
			case a.readiness != nil:
				readiness = a.readiness
			case a.id != "":
				got[a.id] = a
			}
			if !send() {
				return
			}
		}
	}()
	return out
}

func summarize(head overview.Head, ids []section.ID, got map[section.ID]answer, reading *engine.Reading, all *machines.AllMachines, rest *machines.RollUp, refused *Refusal) overview.Summary {
	state, own := engineOf(head, reading)
	own = append(own, otherMacsRefused(head, reading)...)
	if refused != nil {
		// invariant: a file of the owner's refused is never silent where the
		// engine answers: it is a need, with the file to fix, while the run
		// reads the built-in packages.
		own = append(own, finding.Finding{Machine: machine.Ref{Name: head.Name}, Section: section.Overview, Severity: finding.Broken, Subject: overview.RefusedSubject,
			Text: refused.Text, Fix: finding.Fix{Path: refused.File}})
	}
	var vms []overview.VM
	if all != nil {
		var found []finding.Finding
		found, vms = thisMacsVMs(*all)
		own = append(own, found...)
	}
	reads := make([]overview.Read, 0, len(ids))
	for _, id := range ids {
		a, ok := got[id]
		var refused *fail.Error
		switch {
		case !ok:
			reads = append(reads, overview.Pending(id))
		case errors.As(a.err, &refused) && refused.Type == fail.NotForThisMachine:
		case a.err != nil && state == overview.EngineStopped:
			reads = append(reads, overview.Unread(id, "needs the engine"))
		case a.err != nil:
			reads = append(reads, overview.Unread(id, "not read"))
		default:
			reads = append(reads, a.read)
		}
	}
	return overview.Summarize(head, state, own, reads, vms, rest)
}

// value: a Mac's engine as engine.read tells it, and the finding a stopped
// one is; a machine whose engine is its Mac's has none of its own.
func engineOf(head overview.Head, r *engine.Reading) (overview.Engine, []finding.Finding) {
	if r == nil || r.State == "" {
		return overview.EngineNone, nil
	}
	mac := machine.Ref{Name: head.Name}
	switch r.State {
	case machines.EngineStopped:
		return overview.EngineStopped, []finding.Finding{{Machine: mac, Section: section.Overview, Severity: finding.NeedsALook, Urgency: finding.Red, Subject: "engine",
			Text: "Engine stopped", Fix: finding.Fix{Call: "engine.start"}}}
	case machines.EngineNotInstalled:
		return overview.EngineStopped, []finding.Finding{{Machine: mac, Section: section.Overview, Severity: finding.NeedsALook, Urgency: finding.Red, Subject: "engine",
			Text: "Engine not installed", Fix: finding.Fix{Call: "engine.start"}}}
	case machines.EngineRunning:
	}
	switch r.BookState {
	case engine.BookChanged:
		// invariant: a device book its engine did not write is never
		// silent: it is a need, red, until each device is added again.
		return overview.EngineRunning, []finding.Finding{{Machine: mac, Section: section.Overview, Severity: finding.Broken, Urgency: finding.Red, Subject: overview.DevicesSubject,
			Text: devices.ChangedOutside, Fix: finding.Fix{Command: "station devices", InTerminal: true}}}
	case engine.BookUnchecked:
		// invariant: a book its engine could not check yet is a need too,
		// for it reaches no VM, in words that blame no one: the keychain
		// to unlock.
		return overview.EngineRunning, []finding.Finding{{Machine: mac, Section: section.Overview, Severity: finding.NeedsALook, Urgency: finding.Red, Subject: overview.DevicesSubject,
			Text: devices.NotChecked, Fix: finding.Fix{Command: "station devices", InTerminal: true}}}
	case engine.BookUnreadable, engine.BookNewer:
		// invariant: a book's file its engine cannot read, or a newer
		// Spwn's book, is a need too, red, in its own words: adding again
		// repairs neither.
		text := devices.CannotRead
		if r.BookState == engine.BookNewer {
			text = devices.ByNewer
		}
		return overview.EngineRunning, []finding.Finding{{Machine: mac, Section: section.Overview, Severity: finding.Broken, Urgency: finding.Red, Subject: overview.DevicesSubject,
			Text: text, Fix: finding.Fix{Command: "station devices", InTerminal: true}}}
	case engine.BookKept:
	}
	return overview.EngineRunning, nil
}

// invariant: another Mac whose stream this engine refuses a part of is never
// silent: one need per Mac, red, with how many of its keys were refused and
// what to do, and never a key; it stays while engine.read says so.
func otherMacsRefused(head overview.Head, r *engine.Reading) []finding.Finding {
	if r == nil {
		return nil
	}
	out := make([]finding.Finding, 0, len(r.Refused)+len(r.Shared))
	for _, refused := range r.Refused {
		out = append(out, finding.Finding{Machine: machine.Ref{Name: head.Name}, Section: section.Overview, Severity: finding.NeedsALook, Urgency: finding.Red,
			Subject: overview.OtherMacSubject + refused.Mac, Text: refused.Text(), Detail: refused.Detail(), Fix: finding.Fix{Command: "station machines", InTerminal: true}})
	}
	// invariant: a VM name two other Macs list accuses neither: one need
	// per name, naming them, with what ends it and no gesture.
	for _, shared := range r.Shared {
		out = append(out, finding.Finding{Machine: machine.Ref{Name: head.Name}, Section: section.Overview, Severity: finding.NeedsALook, Urgency: finding.Red,
			Subject: overview.SharedNameSubject + shared.Name, Text: shared.Text(), Detail: shared.Detail()})
	}
	return out
}

// value: what a Mac's Overview reads of All machines: its hypervisor's
// silence, its VMs, their findings; the other Macs are All machines' own.
func thisMacsVMs(f machines.AllMachines) ([]finding.Finding, []overview.VM) {
	i := slices.IndexFunc(f.Macs, func(h machines.MacView) bool { return h.ThisMac })
	if i < 0 {
		return nil, nil
	}
	h := f.Macs[i]
	var own []finding.Finding
	if silent, ok := machines.SilentHypervisor(f, h); ok {
		own = append(own, silent)
	}
	for _, fd := range machines.Findings(f) {
		if fd.Machine.On == h.Name {
			own = append(own, fd)
		}
	}
	vms := []overview.VM{}
	for _, vm := range machines.Ordered(h.VMs) {
		failing, _ := machines.GuestFailing(vm)
		vms = append(vms, overview.VM{Name: vm.Name, Running: vm.State == machines.Running, Failing: failing})
	}
	return own, vms
}
