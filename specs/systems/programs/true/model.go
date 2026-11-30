package truth

import "spwn.sh/specs/systems/program"

// value: `true` with no word, the run that says a machine answers: it prints nothing and exits 0. It reads nothing of
// a machine.
func Model() program.Model {
	return program.Model{
		Program: "true",
		Claims: []program.Claim{{Shape: "", Answer: func(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
			return program.Answer{}, state
		}}},
	}
}
