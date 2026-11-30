package caffeinate

import (
	"strconv"

	"spwn.sh/specs/systems/program"
)

// value: `caffeinate -i -t`, on the Mac alone: the Mac kept from sleeping when idle for that many seconds, which the
// real program holds while it runs and lets go when it exits; with `-w`, it exits too once the process of that number
// has ended, however it ended, so a hold never outlives the process it watches. It prints nothing. A term or a process
// that is no whole number above zero is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "caffeinate",
		Claims: []program.Claim{
			{Shape: "-i -t <seconds>", Answer: held},
			{Shape: "-i -w <process> -t <seconds>", Answer: watching},
		},
	}
}

func held(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	if !counted(words["seconds"]) {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{}, state
}

func watching(state program.State, words map[string]string, stdin string) (program.Answer, program.State) {
	if !counted(words["process"]) {
		return program.Answer{Unproven: true}, state
	}
	return held(state, words, stdin)
}

func counted(word string) bool {
	number, err := strconv.Atoi(word)
	return err == nil && number >= 1
}
