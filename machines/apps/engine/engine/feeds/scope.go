package feeds

import (
	"slices"

	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

func portsScope(all *machines.AllMachines, name string) (ports.Scope, bool) {
	// invariant: a view or a page names its machine by the name the
	// snapshot lists it under, and that name is read over the snapshot's own
	// rows in the order every address is resolved in: this Mac's VM first,
	// then a Mac by its own whole name, else the one other Mac whose list
	// bears it. A name two other Macs bear, or none, has no scope: nothing
	// is matched by a part of a name.
	holds := func(h machines.MacView) bool {
		return slices.ContainsFunc(h.VMs, func(v machines.VM) bool { return v.Name == name })
	}
	var others []string
	for _, h := range all.Macs {
		if h.ThisMac && holds(h) {
			return ports.Scope{VM: name, ThisComputer: true}, true
		}
		if !h.ThisMac && holds(h) {
			others = append(others, h.Name)
		}
	}
	for _, h := range all.Macs {
		if h.Name == name {
			return ports.Scope{Computer: h.Name, ThisComputer: h.ThisMac}, true
		}
	}
	if len(others) != 1 {
		return ports.Scope{}, false
	}
	return ports.Scope{VM: name, Computer: others[0]}, true
}

func portsOf(listed ports.AllMachines, all *machines.AllMachines, name string) ports.AllMachines {
	scope, ok := portsScope(all, name)
	if !ok {
		return ports.AllMachines{Schema: listed.Schema}
	}
	return ports.Of(listed, scope)
}
