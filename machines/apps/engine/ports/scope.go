package ports

import (
	"slices"
	"strings"
)

func Of(f AllMachines, name string) AllMachines {
	// invariant: the ports of one machine, read through the Mac it is on: a
	// Mac's whole, or a VM's shares and listeners alone under its Mac, so a
	// server down still lists what it listened on. A Mac is named in full or
	// as the interface names it, without the `<user>-` its name starts with.
	// A VM is named as an address names one: `<vm>.<mac>` is that Mac's
	// alone, and a bare name This Mac's own VM before another Mac's.
	out := AllMachines{Schema: f.Schema}
	is := func(h MacPorts, mac string) bool { return h.Name == mac || strings.HasSuffix(h.Name, "-"+mac) }
	vm, on, dotted := strings.Cut(name, ".")
	for _, h := range f.Macs {
		if !dotted && is(h, name) {
			out.Macs = []MacPorts{h}
			return out
		}
	}
	name = vm
	macs := slices.Clone(f.Macs)
	slices.SortStableFunc(macs, func(a, b MacPorts) int {
		switch {
		case a.ThisMac == b.ThisMac:
			return 0
		case a.ThisMac:
			return -1
		}
		return 1
	})
	for _, h := range macs {
		if dotted && !is(h, on) {
			continue
		}
		shared := slices.DeleteFunc(slices.Clone(h.Shared), func(s SharedPort) bool { return s.VM != name })
		listened := slices.DeleteFunc(slices.Clone(h.Ports), func(p Port) bool { return p.Machine.Name != name })
		if len(shared) == 0 && len(listened) == 0 {
			continue
		}
		h.Shared, h.Ports, h.Range, h.Listening, h.MacQuiet = shared, listened, nil, nil, 0
		h.Quiet = slices.DeleteFunc(slices.Clone(h.Quiet), func(q Quiet) bool { return q.VM != name })
		h.NotShared = slices.DeleteFunc(slices.Clone(h.NotShared), func(n NotShared) bool { return n.VM != name })
		h.Rights = slices.DeleteFunc(slices.Clone(h.Rights), func(r VMRights) bool { return r.VM != name })
		out.Macs = []MacPorts{h}
		return out
	}
	return out
}
