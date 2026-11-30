package specs_test

import "spwn.sh/specs/systems/program"

// value: the wall of the setting `wallpaper`, a file of the home, and the paper glued to it on a machine that cannot
// take a colour back.
const (
	wall  = "/.wall"
	glued = "/.wall-glued"
)

// value: `paint`, a program the proofs make up for `wallpaper`: it paints the wall a colour it has, and has no red,
// which it refuses with exit 1.
func paint() program.Model {
	return program.Model{Program: "paint", Claims: []program.Claim{{Shape: "<colour>", Answer: func(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
		if words["colour"] == "red" {
			return program.Answer{Stderr: "paint: no red paint\n", Exit: 1}, state
		}
		next := state.Clone()
		next.Files[state.Home+wall] = words["colour"]
		return program.Answer{}, next
	}}}}
}

// value: `strip`, the program that takes the colour back: it empties the wall, and refuses a paper that is glued, with
// exit 1.
func strip() program.Model {
	return program.Model{Program: "strip", Claims: []program.Claim{{Shape: "", Answer: func(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
		if _, ok := state.Files[state.Home+glued]; ok {
			return program.Answer{Stderr: "strip: the paper is glued\n", Exit: 1}, state
		}
		next := state.Clone()
		delete(next.Files, state.Home+wall)
		return program.Answer{}, next
	}}}}
}
