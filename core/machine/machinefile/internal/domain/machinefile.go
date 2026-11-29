package domain

import (
	"slices"

	"spwn.sh/core/machine/machinefile/contract"
)

// invariant: a file is planned whole or not at all: one key nothing owns refuses it, by the name of that key, before
// any owner is asked. The keys are planned in the order of their names, so a plan reads the same twice.
func Ordered(declared, owned []string) ([]string, error) {
	keys := slices.Sorted(slices.Values(declared))
	for _, key := range keys {
		if !slices.Contains(owned, key) {
			return nil, contract.UnknownKey.Of(key)
		}
	}
	return keys, nil
}
