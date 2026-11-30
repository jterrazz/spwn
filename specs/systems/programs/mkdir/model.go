package mkdir

import (
	"path"

	"spwn.sh/specs/systems/program"
)

// value: `mkdir -p`, as far as a case has said what it answers: a folder named by its path from the working directory,
// which is the home, is made with every folder above it, whether or not it was there, and nothing is printed. It reads
// nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "mkdir",
		Claims:  []program.Claim{{Shape: "-p <path>", Answer: made}},
	}
}

func made(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	next := state.Clone()
	if next.Folders == nil {
		next.Folders = map[string]bool{}
	}
	for folder := path.Clean(state.Home + "/" + words["path"]); folder != state.Home && folder != "/"; folder = path.Dir(folder) {
		next.Folders[folder] = true
	}
	return program.Answer{}, next
}
