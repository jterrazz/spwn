package domain

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"slices"
	"strings"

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

// invariant: the digest names one plan: the machine, the file and every step in its order, each by its key, its
// words, its command and whether it runs as root. Two plans that differ in any of them never share it, and the same
// plan read twice gives it twice.
func Digest(machine, file string, steps []contract.Step) string {
	written, _ := json.Marshal(struct {
		Machine string          `json:"machine"`
		File    string          `json:"file"`
		Steps   []contract.Step `json:"steps"`
	}{machine, file, steps})
	sum := sha256.Sum256(written)
	return hex.EncodeToString(sum[:8])
}

// invariant: a plan is told in one line, each step in its order by its key, its words and its exact command, an admin
// step marked so; a plan with no step says it does nothing.
func Told(steps []contract.Step) string {
	if len(steps) == 0 {
		return "nothing to do"
	}
	told := make([]string, len(steps))
	for i, step := range steps {
		run := step.Run
		if step.Root {
			run = "as root: " + run
		}
		told[i] = step.Key + ": " + step.Does + " (" + run + ")"
	}
	return strings.Join(told, "; ")
}
