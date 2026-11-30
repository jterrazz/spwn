package specs_test

import "spwn.sh/specs/systems/program"

// value: where `motd` finds the message of the day, laid by the proof as the state of the machine.
const message = "/etc/motd"

// value: `motd`, a program the proofs make up for the specimen: it prints the message of the day, and a machine that
// holds none answers what no case has said.
func motd() program.Model {
	return program.Model{Program: "motd", Claims: []program.Claim{{Shape: "", Answer: func(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
		said, ok := state.Files[message]
		if !ok {
			return program.Answer{Unproven: true}, state
		}
		return program.Answer{Stdout: said}, state
	}}}}
}
