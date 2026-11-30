package id

import (
	"strconv"

	"spwn.sh/specs/systems/program"
)

// value: `id -u`, on both systems: the number of the machine's user. A state that names none is unproven. It reads
// nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "id",
		Claims:  []program.Claim{{Shape: "-u", Answer: number}},
	}
}

func number(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.UID < 1 {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: strconv.Itoa(state.UID) + "\n"}, state
}
