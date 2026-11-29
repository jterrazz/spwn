package wire

import (
	corejsonfile "github.com/jterrazz/studio-station/apps/engine/core/adapter/jsonfile"
)

// invariant: the keys of preferences.json station no longer reads, the one
// set of them: each is said by a store.RetiredKeyError with what its owner
// changes by hand, since station never rewrites a file of his, and no live
// description of the file names one.
func retiredPreferences() []corejsonfile.Retired {
	return []corejsonfile.Retired{
		{
			Key: "vm_user",
			Do: `a VM's user is its image's own account, recorded with the VM, and a VM made before that is reached as this Mac's account, so delete that line` +
				` (a VM made under a vm_user that was not this Mac's account is reached again once its record names it: "user" in ~/.local/state/station/vms/<vm>.json)`,
		},
	}
}
