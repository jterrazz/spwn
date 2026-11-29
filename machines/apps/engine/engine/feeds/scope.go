package feeds

import (
	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

func portsOf(listed ports.AllMachines, all *machines.AllMachines, name string) ports.AllMachines {
	// invariant: a view or a page names its machine by text, found by
	// machines.Find, the one order of this side; a name it does not find
	// lists nothing.
	found, ok := machines.FindTyped(*all, name)
	if !ok {
		return ports.AllMachines{Schema: listed.Schema}
	}
	scope := ports.Scope{Computer: found.Mac.Name, ThisComputer: found.Mac.ThisMac}
	if found.IsVM {
		scope.VM = found.VM.Name
	}
	return ports.Of(listed, scope)
}
