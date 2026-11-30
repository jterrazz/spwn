package tailscale

import (
	"fmt"
	"maps"
	"slices"

	"spwn.sh/specs/systems/program"
)

// value: `tailscale serve status` and `funnel status`, the reads a share of a port starts from, as far as a case has
// said what they answer: a tailnet served nothing is an empty JSON object. What is served, a share set or taken back
// and the node's own status are unproven: a case of them needs a node signed in to a tailnet. What it reads of a
// machine is each port served and its target.
func Model() program.Model {
	return program.Model{
		Program: "tailscale",
		Claims: []program.Claim{
			{Shape: "serve status --json", Answer: served},
			{Shape: "funnel status --json", Answer: served},
		},
		Observe: observe,
	}
}

func served(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if len(state.Shares) > 0 {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: "{}\n"}, state
}

func observe(state program.State) []string {
	seen := []string{}
	for _, port := range slices.Sorted(maps.Keys(state.Shares)) {
		seen = append(seen, fmt.Sprintf("%d %s", port, state.Shares[port]))
	}
	return seen
}
