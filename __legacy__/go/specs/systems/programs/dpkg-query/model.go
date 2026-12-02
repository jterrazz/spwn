package dpkgquery

import (
	"maps"
	"slices"

	"spwn.sh/specs/systems/program"
)

// value: `dpkg-query --show`, as far as a case has said what it answers: the version of a package the state holds, on
// a line of its own, or, for one it does not hold, that none was found, and an exit of 1. What it reads of a machine is
// every package and its version.
func Model() program.Model {
	return program.Model{
		Program: "dpkg-query",
		Claims:  []program.Claim{{Shape: `--show --showformat=${Version}\n <name>`, Answer: version}},
		Observe: observe,
	}
}

func version(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	held, found := state.Packages[words["name"]]
	if !found {
		return program.Answer{Stderr: "dpkg-query: no packages found matching " + words["name"] + "\n", Exit: 1}, state
	}
	return program.Answer{Stdout: held + "\n"}, state
}

func observe(state program.State) []string {
	seen := []string{}
	for _, name := range slices.Sorted(maps.Keys(state.Packages)) {
		seen = append(seen, name+"="+state.Packages[name])
	}
	return seen
}
