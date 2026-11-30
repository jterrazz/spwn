package domain

import (
	"strings"

	"spwn.sh/core/machine/plugin/contract"
)

// value: what a plugin requires on the machine it is installed on, by its Library name, and whether a source holds
// it: the `requires` of its file, and the plugin that gives the way of the method chosen for that machine.
type Requires func(name string) ([]string, bool)

// invariant: the order plugins are installed in: each after every plugin it requires, each once however many
// require it, and those asked first in the order asked. A plugin no source holds, asked or required, refuses the
// whole order before anything is installed, and so does a ring of plugins that require each other, named round.
func Order(wanted []string, requires Requires) ([]string, error) {
	var (
		order []string
		done  = map[string]bool{}
		path  []string
	)
	var visit func(name, by string) error
	visit = func(name, by string) error {
		if done[name] {
			return nil
		}
		for i, on := range path {
			if on == name {
				return contract.Cycle.Of(strings.Join(append(path[i:], name), " requires "))
			}
		}
		needs, held := requires(name)
		if !held {
			if by == "" {
				return contract.Unknown.Of(name)
			}
			return contract.Unknown.Of(name + ", which " + by + " requires")
		}
		path = append(path, name)
		for _, need := range needs {
			if err := visit(need, name); err != nil {
				return err
			}
		}
		path = path[:len(path)-1]
		done[name] = true
		order = append(order, name)
		return nil
	}
	for _, name := range wanted {
		if err := visit(name, ""); err != nil {
			return nil, err
		}
	}
	return order, nil
}
