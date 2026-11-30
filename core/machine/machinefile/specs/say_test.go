package specs_test

import "spwn.sh/specs/systems/program"

// value: `say`, a program the proofs make up for the key `greeting`: it says a word and prints it, and refuses to
// shout, exit 1 with the reason on its error stream.
func say() program.Model {
	return program.Model{Program: "say", Claims: []program.Claim{{Shape: "<word>", Answer: func(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
		if words["word"] == "shout" {
			return program.Answer{Stderr: "say: a word is said, never shouted\n", Exit: 1}, state
		}
		return program.Answer{Stdout: words["word"] + "\n"}, state
	}}}}
}
