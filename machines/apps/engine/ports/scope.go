package ports

import "slices"

// value: the one machine a listing is kept to, as the resolution of its
// address names it: a computer whole, or a VM under the computer that holds
// it. It carries no typed text: a name is resolved before it is a Scope.

type Scope struct {
	// value: the VM kept alone; empty keeps the computer whole.
	VM string
	// value: the computer, by its own name; unread when it is this one.
	Computer string
	// value: this computer, which a listing marks rather than names.
	ThisComputer bool
}

func (s Scope) is(h MacPorts) bool {
	if s.ThisComputer {
		return h.ThisMac
	}
	return !h.ThisMac && h.Name == s.Computer
}

func Of(f AllMachines, s Scope) AllMachines {
	// invariant: the ports of one machine, read through the Mac it is on: a
	// Mac's whole, or a VM's shares and listeners alone under its Mac, so a
	// server down still lists what it listened on. The Mac is the scope's
	// own and no other: no name is matched here, by a part or by a suffix.
	out := AllMachines{Schema: f.Schema}
	for _, h := range f.Macs {
		if !s.is(h) {
			continue
		}
		if s.VM == "" {
			out.Macs = []MacPorts{h}
			return out
		}
		shared := slices.DeleteFunc(slices.Clone(h.Shared), func(p SharedPort) bool { return p.VM != s.VM })
		listened := slices.DeleteFunc(slices.Clone(h.Ports), func(p Port) bool { return p.Machine.Name != s.VM })
		if len(shared) == 0 && len(listened) == 0 {
			return out
		}
		h.Shared, h.Ports, h.Range, h.Listening, h.MacQuiet = shared, listened, nil, nil, 0
		h.Quiet = slices.DeleteFunc(slices.Clone(h.Quiet), func(q Quiet) bool { return q.VM != s.VM })
		h.NotShared = slices.DeleteFunc(slices.Clone(h.NotShared), func(n NotShared) bool { return n.VM != s.VM })
		h.Rights = slices.DeleteFunc(slices.Clone(h.Rights), func(r VMRights) bool { return r.VM != s.VM })
		out.Macs = []MacPorts{h}
		return out
	}
	return out
}
