package overview

import "cmp"

func (s Summary) Reported(by string, theirs func(machine string) bool) Summary {
	// invariant: an Overview another computer reported acts on nothing here.
	// Each need of it is built again from the fields named below, so a field
	// a need gains tomorrow is absent from a report until it is named here.
	// Who reported it (by) and which machines it may speak for (theirs) are
	// the knowledge of the engine that took it, the link or the connection
	// it came over, never a field of the Overview.
	needs := make([]Need, 0, len(s.Needs))
	for _, n := range s.Needs {
		needs = append(needs, n.reported(by, theirs))
	}
	s.Needs = needs
	return s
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
