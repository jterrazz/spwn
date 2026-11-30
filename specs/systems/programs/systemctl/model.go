package systemctl

import (
	"maps"
	"slices"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: `systemctl is-active` and `is-enabled`, as far as a case has said what they answer: a unit is named with or
// without its `.service`; a service the state knows says its word, `active` and `enabled` exiting 0 and `disabled`
// exiting 1; a unit the system does not know is `inactive` and `not-found`, each exiting 4. A word no case has said is
// unproven. What it reads of a machine is every service and its two words.
func Model() program.Model {
	return program.Model{
		Program: "systemctl",
		Claims: []program.Claim{
			{Shape: "is-active <unit>", Answer: active},
			{Shape: "is-enabled <unit>", Answer: enabled},
		},
		Observe: observe,
	}
}

func active(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	service, known := state.Services[strings.TrimSuffix(words["unit"], ".service")]
	switch {
	case !known:
		return program.Answer{Stdout: "inactive\n", Exit: 4}, state
	case service.Activity == program.Active:
		return program.Answer{Stdout: string(program.Active) + "\n"}, state
	}
	return program.Answer{Unproven: true}, state
}

func enabled(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	service, known := state.Services[strings.TrimSuffix(words["unit"], ".service")]
	switch {
	case !known:
		return program.Answer{Stdout: "not-found\n", Exit: 4}, state
	case service.Startup == program.Disabled:
		return program.Answer{Stdout: string(program.Disabled) + "\n", Exit: 1}, state
	case service.Startup == program.Enabled:
		return program.Answer{Stdout: string(program.Enabled) + "\n"}, state
	}
	return program.Answer{Unproven: true}, state
}

func observe(state program.State) []string {
	seen := []string{}
	for _, unit := range slices.Sorted(maps.Keys(state.Services)) {
		seen = append(seen, unit+" "+string(state.Services[unit].Activity)+" "+string(state.Services[unit].Startup))
	}
	return seen
}
