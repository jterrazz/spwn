package machines

import (
	"slices"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
)

// value: a machine found in All machines: a Mac, or a VM with the Mac that
// holds it.

type Found struct {
	Mac  MacView
	VM   VM
	IsVM bool
}

func (h MacView) Holds(vm string) (VM, bool) {
	i := slices.IndexFunc(h.VMs, func(v VM) bool { return v.Name == vm })
	if i < 0 {
		return VM{}, false
	}
	return h.VMs[i], true
}

func AddressOf(h MacView, vm string) string {
	// value: the address a page or a link names a VM by: its bare name for
	// This Mac's own, `<vm>.<mac>` for another Mac's, whether or not another
	// machine bears the name, so the page it opens is that VM's alone.
	if h.ThisMac {
		return vm
	}
	return machine.Ref{Name: vm, On: h.Name}.Address()
}

func (f AllMachines) mac(name string) (MacView, bool) {
	// value: a Mac by its own whole name, else by its short name, the one
	// without the `<user>-` every Mac's name starts with; never by a part
	// of its name.
	if i := slices.IndexFunc(f.Macs, func(h MacView) bool { return h.Name == name }); i >= 0 {
		return f.Macs[i], true
	}
	owner := f.owner()
	if owner == "" {
		return MacView{}, false
	}
	if i := slices.IndexFunc(f.Macs, func(h MacView) bool { return h.Name == owner+"-"+name }); i >= 0 {
		return f.Macs[i], true
	}
	return MacView{}, false
}

func Find(f AllMachines, at machine.Ref) (Found, bool) {
	// invariant: the one place a page, a view or a command finds a machine
	// of All machines by the name it was given, in the order every address
	// is resolved in (core/call's Resolver, which this side may not import;
	// wire's test holds the two to one table). `<vm>.<mac>` is that VM of
	// that Mac and no other, its VM half never a Mac's own name. A bare name
	// is This Mac's VM first, then a Mac by its whole name, then by its
	// short name, else the one other Mac's VM that bears it; two other Macs
	// that bear it find nothing. Never the first match in list order, never
	// the end of a name.
	if at.On != "" {
		// invariant: the Mac half is read as a bare name is, so one that
		// This Mac's VM bears names no Mac.
		for _, h := range f.Macs {
			if _, own := h.Holds(at.On); own && h.ThisMac {
				return Found{}, false
			}
		}
		h, known := f.mac(at.On)
		if named, is := f.mac(at.Name); !known || is && named.Name == at.Name {
			return Found{}, false
		}
		vm, held := h.Holds(at.Name)
		return Found{Mac: h, VM: vm, IsVM: true}, held
	}
	var others []Found
	for _, h := range f.Macs {
		vm, held := h.Holds(at.Name)
		if held && h.ThisMac {
			return Found{Mac: h, VM: vm, IsVM: true}, true
		}
		if held {
			others = append(others, Found{Mac: h, VM: vm, IsVM: true})
		}
	}
	if h, known := f.mac(at.Name); known {
		return Found{Mac: h}, true
	}
	if len(others) != 1 {
		return Found{}, false
	}
	return others[0], true
}

func FindTyped(f AllMachines, name string) (Found, bool) {
	// value: the machine a page id or a subject names, an address in text.
	at, err := machine.ParseAddress(name)
	if err != nil {
		return Found{}, false
	}
	return Find(f, at)
}
