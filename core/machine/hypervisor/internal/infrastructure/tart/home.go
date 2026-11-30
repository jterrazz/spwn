package tart

import (
	"path/filepath"

	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/machine/hypervisor/contract"
)

// invariant: every run of `tart` is told where its guests are by TART_HOME, set here and only here, to the folder of
// the engine's own guests inside the engine's own folder of state: never inherited from the engine, never the folder
// `tart` takes when it is not told, so no run of this engine reaches a guest the released Spwn runs. A folder of state
// that is not absolute, not written clean, or not the engine's own leaf is refused before any run.
const (
	variable = "TART_HOME"
	guests   = "hypervisor"
)

// value: the programs `tart` and the Mac's routes are looked for in, and nothing else of the engine's own.
const programs = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

func home(state string) (string, error) {
	if !filepath.IsAbs(state) || filepath.Clean(state) != state || filepath.Base(state) != configuration.Leaf {
		return "", contract.Unbooted.Of(state + ": not the engine's own folder of state")
	}
	return filepath.Join(state, guests), nil
}

func environment(folder string) []string {
	return []string{"PATH=" + programs, variable + "=" + folder}
}
