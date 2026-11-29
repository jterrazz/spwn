package wire

import (
	"github.com/jterrazz/studio-station/apps/engine/core/store"
)

// invariant: the keys of preferences.json station no longer reads, the one
// set of them: none stops a call, each is said as a need and on stderr with
// what its owner changes by hand, since station never rewrites that line of
// his, and no live description of the file names one.
func retiredPreferences() []store.Retired {
	return []store.Retired{
		{
			Key: "vm_user",
			Do:  `a VM's user is its image's own account, kept in the VM's record, so delete that line`,
		},
	}
}
