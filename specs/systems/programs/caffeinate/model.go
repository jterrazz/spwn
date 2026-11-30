package caffeinate

import (
	"strconv"

	"spwn.sh/specs/systems/program"
)

// value: `caffeinate -i -t`, on the Mac alone: the Mac kept from sleeping when idle for that many seconds, which the
// real program holds while it runs and lets go when it exits. It prints nothing. A term that is no whole count of
// seconds above zero is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "caffeinate",
		Claims:  []program.Claim{{Shape: "-i -t <seconds>", Answer: held}},
	}
}

func held(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	if seconds, err := strconv.Atoi(words["seconds"]); err != nil || seconds < 1 {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{}, state
}
