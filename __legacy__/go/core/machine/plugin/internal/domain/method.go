package domain

import (
	"slices"

	"spwn.sh/core/machine/plugin/contract"
	"spwn.sh/core/plugin"
)

// value: what the plan reads of the machine to choose a method: its system, the families it belongs to, and the
// ways it already has, as the programs it holds give them (apt-get gives `apt`).
type System struct {
	OS       string
	Families []string
	Ways     []string
}

// invariant: the method of an app on a system is the first of its methods written for that system, by `os` or by a
// family it belongs to; an app with none for it is refused, named.
func Choose(name string, app plugin.App, system System) (plugin.Method, error) {
	for _, method := range app.Methods {
		if method.OS == "any" || method.OS != "" && method.OS == system.OS || method.Family != "" && slices.Contains(system.Families, method.Family) {
			return method, nil
		}
	}
	return plugin.Method{}, contract.NoMethod.Of(name + " on " + system.OS)
}

// value: the way of a method, as a manifest writes it.
func Way(method plugin.Method) string {
	switch {
	case len(method.Apt) > 0:
		return "apt"
	case method.Cask != "":
		return "cask"
	case method.Bun != "":
		return "bun"
	case method.Script != nil:
		return "script"
	}
	return "path"
}

// invariant: what the chosen method requires besides the plugin's own `requires`: the plugin whose app gives its way,
// when the machine does not already have that way. A way the system gives (apt on Debian, a script, the folders it
// holds) requires nothing; the plugins are the Library's, by name.
func Brings(method plugin.Method, system System, library map[string]plugin.Manifest) []string {
	way := Way(method)
	if way == "script" || way == "path" || slices.Contains(system.Ways, way) {
		return nil
	}
	var giving []string
	for name, manifest := range library {
		if manifest.App != nil && slices.Contains(manifest.App.Installs, way) {
			giving = append(giving, name)
		}
	}
	slices.Sort(giving)
	return giving[:min(len(giving), 1)]
}
