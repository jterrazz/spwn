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

// invariant: a key is planned after every key it waits on that the plan holds, and otherwise in the order of the
// names, so a plan still reads the same twice; keys that wait on each other, through any number of others, are
// refused by the loop they make, before any owner is asked.
func Waiting(names []string, waits map[string][]string) ([]string, error) {
	ordered := make([]string, 0, len(names))
	state := map[string]int{}
	var visit func(name string, path []string) error
	visit = func(name string, path []string) error {
		switch state[name] {
		case 1:
			loop := append(path[slices.Index(path, name):], name)
			return contract.WaitsOnItself.Of(strings.Join(loop, " -> "))
		case 2:
			return nil
		}
		state[name] = 1
		for _, waited := range slices.Sorted(slices.Values(waits[name])) {
			if !slices.Contains(names, waited) {
				continue
			}
			if err := visit(waited, append(path, name)); err != nil {
				return err
			}
		}
		state[name] = 2
		ordered = append(ordered, name)
		return nil
	}
	for _, name := range slices.Sorted(slices.Values(names)) {
		if err := visit(name, nil); err != nil {
			return nil, err
		}
	}
	return ordered, nil
}

// value: the parts of a machine's life a plan reads, in the order a machine lives them; the last is the one read
// when none is named.
var phases = []string{"image", "boot", "apply"}

// invariant: a phase named is one of the three, and none named is apply.
func PhaseOf(named string) (string, error) {
	switch {
	case named == "":
		return phases[len(phases)-1], nil
	case !slices.Contains(phases, named):
		return "", contract.BadPhase.Of(named)
	}
	return named, nil
}

// invariant: a key that names no phase is planned in apply.
func In(phase, part string) bool {
	if phase == "" {
		phase = phases[len(phases)-1]
	}
	return phase == part
}

// invariant: what a removal may take back is what the record lists and the wanted document does not, each item once,
// in the order of their names.
func Gone(recorded, wanted []string) []string {
	var gone []string
	for _, item := range recorded {
		if !slices.Contains(wanted, item) && !slices.Contains(gone, item) {
			gone = append(gone, item)
		}
	}
	slices.Sort(gone)
	return gone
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
// step and a step that takes back marked so; a plan with no step says it does nothing.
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
		key := step.Key
		if step.Removes {
			key += ", taken back"
		}
		told[i] = key + ": " + step.Does + " (" + run + ")"
	}
	return strings.Join(told, "; ")
}
