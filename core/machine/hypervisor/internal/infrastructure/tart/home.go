package tart

import (
	"path/filepath"

	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/machine/hypervisor/contract"
)

// invariant: every run of `tart` is told where its guests are by TART_HOME, set here and only here, to the folder of
// the engine's own machines inside the engine's own folder of data: never inherited from the engine, never the folder
// `tart` takes when it is not told, so no run of this engine reaches a guest the released Spwn runs. A folder of data
// that is not absolute, not written clean, or not the engine's own leaf is refused before any run.
const variable = "TART_HOME"

// value: the folders `tart` and the Mac's routes are looked for in after the PATH the engine was given, so a Mac
// app opened with the system's short PATH still finds a `tart` installed by Homebrew.
const programs = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

func home(data string) (string, error) {
	if !filepath.IsAbs(data) || filepath.Clean(data) != data || filepath.Base(data) != configuration.Leaf {
		return "", contract.Unbooted.Of(data + ": not the engine's own folder of data")
	}
	return filepath.Join(data, configuration.Machines), nil
}

// invariant: a run is handed two variables and no other: the PATH, the engine's own then the folders of `programs`,
// and TART_HOME.
func environment(path, folder string) []string {
	found := programs
	if path != "" {
		found = path + ":" + programs
	}
	return []string{"PATH=" + found, variable + "=" + folder}
}
