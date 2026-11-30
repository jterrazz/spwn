package uname

import "spwn.sh/specs/systems/program"

// value: `uname -s`, the name of the kernel the state reports, as each kernel says it: `Linux`, `Darwin`. A state that
// reports none is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "uname",
		Claims:  []program.Claim{{Shape: "-s", Answer: kernel}},
	}
}

func kernel(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Hardware.Kernel == "" {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: state.Hardware.Kernel + "\n"}, state
}
