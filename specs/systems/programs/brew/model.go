package brew

import (
	"slices"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: `brew list --cask`, the read of the store's `cask` methods, as far as a case has said what it answers: the
// casks the state holds, one a line in order, and nothing for none. An install is unproven: no case runs one. What it
// reads of a machine is those casks.
func Model() program.Model {
	return program.Model{
		Program: "brew",
		Claims:  []program.Claim{{Shape: "list --cask", Answer: listed}},
		Observe: func(state program.State) []string { return slices.Sorted(slices.Values(state.Casks)) },
	}
}

func listed(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	casks := slices.Sorted(slices.Values(state.Casks))
	if len(casks) == 0 {
		return program.Answer{}, state
	}
	return program.Answer{Stdout: strings.Join(casks, "\n") + "\n"}, state
}
