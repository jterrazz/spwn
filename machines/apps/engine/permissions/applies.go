package permissions

import "github.com/jterrazz/studio-station/apps/engine/core/machine"

var OnAMac machine.Applies = func(p machine.Profile) machine.Verdict {
	// invariant: a permission is macOS's consent to the Mac's own Spwn; a VM
	// asks none of its own.
	if p.Kind == machine.Computer {
		return machine.Yes
	}
	return machine.No("permissions are a Mac's")
}
