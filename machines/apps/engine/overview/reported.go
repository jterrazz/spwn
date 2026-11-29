package overview

import (
	"cmp"

	"github.com/jterrazz/studio-station/apps/engine/core/verdict"
)

func (s Summary) Reported(name, by string, theirs func(machine string) bool) Summary {
	// invariant: an Overview another computer reported acts on nothing here.
	// It is built again, whole, from the fields named below and in the
	// builders of each type it holds, so a field any of them gains tomorrow
	// is absent from a report until it is named. Which machine it is of
	// (name), who reported it (by) and which machines it may speak for
	// (theirs) are the knowledge of the engine that took it, the link or the
	// connection it came over, never a field of the Overview: its head is
	// never This Mac's.
	needs := make([]Need, 0, len(s.Needs))
	for _, n := range s.Needs {
		needs = append(needs, n.reported(by, theirs))
	}
	return Summary{
		By:        by,
		Head:      s.Head.reported(name),
		Engine:    s.Engine,
		Needs:     needs,
		Lines:     each(s.Lines, Line.reported),
		VMs:       each(s.VMs, VM.reported),
		Machines:  s.Machines,
		Pending:   s.Pending,
		Readiness: each(s.Readiness, Check.reported),
		Verdict:   said(s.Verdict),
		Read:      s.Read,
	}
}

func each[T any](all []T, built func(T) T) []T {
	if all == nil {
		return nil
	}
	out := make([]T, 0, len(all))
	for _, one := range all {
		out = append(out, built(one))
	}
	return out
}

func (h Head) reported(name string) Head {
	out := Head{Name: name, Kind: h.Kind, Up: h.Up}
	if h.Verdict != nil {
		v := said(*h.Verdict)
		out.Verdict = &v
	}
	return out
}

func said(v verdict.Verdict) verdict.Verdict {
	return verdict.Verdict{Tone: v.Tone, Sentence: v.Sentence, Line: v.Line}
}

func (l Line) reported() Line {
	return Line{Section: l.Section, Parts: each(l.Parts, Part.reported), Pending: l.Pending, Unread: l.Unread}
}

func (p Part) reported() Part {
	return Part{State: p.State, N: p.N, Word: p.Word, Counted: p.Counted, Bytes: p.Bytes, Key: p.Key, Of: p.Of}
}

func (vm VM) reported() VM {
	return VM{Name: vm.Name, Running: vm.Running, Failing: vm.Failing}
}

func (c Check) reported() Check {
	return Check{Name: c.Name, State: c.State, Value: c.Value, Detail: c.Detail}
}

func (n Need) reported(by string, theirs func(machine string) bool) Need {
	// invariant: what a report keeps is words and marks: what it is of, what
	// it says, how grave, the file it names, and the line its reporter said,
	// as Theirs. The machine it names and the call it carries are kept only
	// for a machine its reporter may speak for; a line to run, a terminal
	// and a pane are never.
	out := Need{
		By:      by,
		Section: n.Section, Subject: n.Subject, Text: n.Text, Detail: n.Detail,
		Broken: n.Broken, Severity: n.Severity, Upkeep: n.Upkeep, Verb: n.Verb, Mark: n.Mark, Noun: n.Noun,
		Path:   n.Path,
		Theirs: cmp.Or(n.Command, n.Theirs),
	}
	if theirs(n.Machine) {
		out.Machine = n.Machine
	}
	if n.Call != "" && theirs(n.On) {
		out.Call, out.Args, out.On, out.Confirm = n.Call, n.Args, n.On, n.Confirm
	}
	return out
}
