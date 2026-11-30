package calls

import (
	"context"
	"strconv"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/journal"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/machines"
)

type ReadIn struct {
	// value: that Mac and its VMs alone; a VM's name or address, that VM
	// alone.
	Mac string
	// value: that machine alone, by its name or its address.
	Machine string
	// value: the lines of that app, machine, setting, skill or image alone.
	Subject *journal.Subject
	// value: only the newest night of the Macs asked.
	Night bool
	// value: the day the read ends before, excluded, "YYYY-MM-DD"; empty
	// reads up to today.
	Before string
	// value: the days before it the read covers: 7 when none, 30 at most.
	Days int
}

var Read = call.Call[Deps, ReadIn, journal.Reading]{
	Name: "journal.read", Where: call.InProcess, Applies: Applies,
	Errors: []fail.Code{UnknownMac, UnknownMachine, BadDay, Unreadable},
	Run: func(ctx context.Context, d Deps, in ReadIn, _ call.Progress) (journal.Reading, error) {
		// invariant: every Mac asked answers its own lines and its VMs'; a
		// Mac that does not, or whose station keeps none, is an Unheard row,
		// never a refusal; This Mac's journal that does not read is one.
		if in.Before != "" {
			if _, err := time.Parse(journal.DayForm, in.Before); err != nil {
				return journal.Reading{}, fail.New(fail.Refused, BadDay, in.Before, nil)
			}
		}
		all, err := d.Macs.Machines(ctx)
		if err != nil {
			return journal.Reading{}, err
		}
		asked, one, err := askedOf(all, in)
		if err != nil {
			return journal.Reading{}, err
		}
		now := d.Now()
		since := now.Add(-journal.Horizon)
		var lines []journal.Line
		var unheard []journal.Unheard
		var others []string
		for _, mac := range asked {
			if !mac.ThisMac {
				others = append(others, mac.Name)
				continue
			}
			own, err := d.Journal.Lines(ctx, since, time.Time{})
			if err != nil {
				return journal.Reading{}, coded(err)
			}
			lines = append(lines, own...)
		}
		answers := d.Macs.Kept(ctx, others, KeptIn{Since: since})
		if err := ctx.Err(); err != nil {
			return journal.Reading{}, err
		}
		for _, mac := range others {
			a := answers[mac]
			if a.Lines == nil && a.Why != "" {
				unheard = append(unheard, journal.Unheard{Mac: mac, Why: a.Why})
				continue
			}
			lines = append(lines, addressed(a.Lines, mac)...)
		}
		gone(lines, all, d.Known)
		days := in.Days
		if days <= 0 {
			days = journal.Days
		}
		days = min(days, journal.MostDays)
		groups, next := journal.Read(lines, now, journal.Query{
			Before: in.Before, Days: days, Night: in.Night,
			Narrowed: in.Mac != "" || in.Machine != "" || in.Subject != nil,
			Keep:     keep(in, one),
		})
		out := journal.Reading{Groups: groups, Unheard: unheard, Next: next}
		if len(groups) == 0 && len(unheard) == 0 {
			out.Empty = emptyOf(in, days, now)
		}
		return out, nil
	},
}

// invariant: a line of another Mac's VM is read under that VM's address,
// `<vm>.<mac>`, and so is the machine its retry runs on: This Mac's own VM
// of the same name keeps the bare name, and the two never read as one. The
// Mac's own lines came under the name This Mac added it by.
func addressed(lines []journal.Line, mac string) []journal.Line {
	at := func(name string) string {
		if name == "" || name == mac {
			return name
		}
		return machine.Ref{Name: name, On: mac}.Address()
	}
	out := make([]journal.Line, len(lines))
	for i, l := range lines {
		l.Machine = at(l.Machine)
		if l.Retry != nil {
			retry := *l.Retry
			retry.On = at(retry.On)
			l.Retry = &retry
		}
		out[i] = l
	}
	return out
}

// invariant: the Macs a read asks, and the one machine it narrows to, by
// the name its lines carry, when it names one. A name is found as every
// address is (machines.Find): `<vm>.<mac>` is that Mac's VM and no other,
// a bare name This Mac's VM first. Mac given a VM narrows to that VM.
func askedOf(all machines.AllMachines, in ReadIn) ([]machines.MacView, string, error) {
	name, unknown := in.Mac, UnknownMac
	if name == "" {
		name, unknown = in.Machine, UnknownMachine
	}
	if name == "" {
		return all.Macs, "", nil
	}
	found, ok := machines.FindTyped(all, name)
	if !ok {
		return nil, "", fail.New(fail.NotFound, unknown, name, nil)
	}
	switch {
	case found.IsVM:
		return []machines.MacView{found.Mac}, machines.AddressOf(found.Mac, found.VM.Name), nil
	case in.Mac != "":
		return []machines.MacView{found.Mac}, "", nil
	}
	return []machines.MacView{found.Mac}, found.Mac.Name, nil
}

func keep(in ReadIn, one string) func(journal.Line) bool {
	return func(l journal.Line) bool {
		if one != "" && l.Machine != one {
			return false
		}
		if s := in.Subject; s != nil && (l.Subject == nil || l.Subject.Kind != s.Kind || l.Subject.Name != s.Name) {
			return false
		}
		return true
	}
}

func gone(lines []journal.Line, all machines.AllMachines, known func(journal.Subject) bool) {
	// invariant: a subject whose thing no longer exists at the read keeps
	// its name and says it is gone: a machine no Mac lists, a package or an
	// image the catalog no longer knows.
	names := map[string]bool{}
	for _, mac := range all.Macs {
		names[mac.Name] = true
		for _, vm := range mac.VMs {
			names[vm.Name] = true
		}
	}
	for i, l := range lines {
		if l.Subject == nil {
			continue
		}
		s := *l.Subject
		switch s.Kind {
		case journal.Machine:
			s.Gone = !names[s.Name]
		case journal.App, journal.Setting, journal.Skill, journal.Image:
			s.Gone = known != nil && !known(s)
		}
		lines[i].Subject = &s
	}
}

func emptyOf(in ReadIn, days int, now time.Time) string {
	// value: the engine's sentence for a read that has no line to show.
	if in.Night {
		return "No night upgrade ran in the last 30 days."
	}
	if in.Before == "" {
		return "Nothing was done in the last " + strconv.Itoa(days) + " days."
	}
	return "Nothing was done in the " + strconv.Itoa(days) + " days before " + journal.Words(in.Before, now) + "."
}
