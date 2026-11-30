package skeleton

import (
	"fmt"
)

var ruleK02 = Rule{ID: "K-02", Name: "a configuration key is no setting and no key of a Machinefile", Protects: "how the PROGRAM runs is kept apart, by name, from a state of the owner's machine and from what a machine should be", Check: Tree.configured}

func (t Tree) configured() []string {
	var v []string
	owners := map[string]string{}
	for _, entryPath := range t.entryPaths() {
		for _, setting := range t.document(entryPath).Settings {
			owners[setting.Name] = "the setting " + setting.Name + " of " + entryPath
		}
	}
	for _, brickPath := range t.extensions() {
		for _, key := range t.Bricks[brickPath].Extension.Keys {
			owners[key] = "the Machinefile key of " + brickPath
		}
	}
	for _, brickPath := range t.extensions() {
		for _, key := range t.Bricks[brickPath].Extension.Configuration {
			if other, taken := owners[key]; taken {
				v = append(v, fmt.Sprintf("%s/extension.yaml: the configuration key %s has the name of %s: how the program runs is neither a state of a machine nor what a machine should be", brickPath, key, other))
			}
		}
	}
	return v
}
