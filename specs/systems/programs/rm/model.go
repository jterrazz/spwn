package rm

import (
	"path"

	"spwn.sh/specs/systems/program"
)

// value: `rm -f`, as far as a case has said what it answers: a file named by its path from the working directory,
// which is the home, is removed, and nothing is printed. A file that is not there is answered by an exit no case has
// said yet, so it is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "rm",
		Claims:  []program.Claim{{Shape: "-f <path>", Answer: remove}},
	}
}

func remove(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	file := state.Home + "/" + path.Clean(words["path"])
	if _, ok := state.Files[file]; !ok {
		return program.Answer{Unproven: true}, state
	}
	next := state.Clone()
	delete(next.Files, file)
	return program.Answer{}, next
}
