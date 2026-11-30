package nproc

import (
	"strconv"

	"spwn.sh/specs/systems/program"
)

// value: `nproc`, the count of processors the state reports. A state that reports none is unproven. It reads nothing
// of a machine.
func Model() program.Model {
	return program.Model{
		Program: "nproc",
		Claims:  []program.Claim{{Shape: "", Answer: processors}},
	}
}

func processors(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Hardware.Processors < 1 {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: strconv.Itoa(state.Hardware.Processors) + "\n"}, state
}
