package printenv

import "spwn.sh/specs/systems/program"

// value: `printenv HOME`, the home of the user as a command run on the machine is handed it, wherever that command
// starts. It reads nothing of a machine it writes.
func Model() program.Model {
	return program.Model{
		Program: "printenv",
		Claims:  []program.Claim{{Shape: "HOME", Answer: home}},
	}
}

func home(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	return program.Answer{Stdout: state.Home + "\n"}, state
}
