package overview

import (
	"cmp"
	"slices"
)

func (s Summary) Reported() Summary {
	// invariant: an Overview another Mac reported acts on nothing here: no
	// need of it carries a line to run, a terminal or a pane to open. The
	// line it said stays as words, Theirs. Who reported it is the knowledge
	// of the engine that took it, the link or the connection it came over,
	// never a field of the Overview.
	s.Needs = slices.Clone(s.Needs)
	for i, n := range s.Needs {
		n.Theirs = cmp.Or(n.Command, n.Theirs)
		n.Command, n.InTerminal, n.Pane, n.Object = "", false, "", ""
		s.Needs[i] = n
	}
	return s
}

func (s Summary) Within(theirs func(machine string) bool) Summary {
	// invariant: a call a reported need carries runs at a machine its
	// reporter may speak for, or the need carries none: the name, the input
	// and the typed answer another Mac chose never reach a machine that is
	// not its own.
	s.Needs = slices.Clone(s.Needs)
	for i, n := range s.Needs {
		if n.Call != "" && !theirs(n.On) {
			n.Call, n.Args, n.On, n.Confirm = "", nil, "", ""
		}
		s.Needs[i] = n
	}
	return s
}
