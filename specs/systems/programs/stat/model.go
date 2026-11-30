package stat

import (
	"fmt"
	"maps"
	"path"
	"slices"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: GNU `stat -c`, as far as a case has said what it answers: the mode of a path, in octal, and the owner beside
// it for a path whose owner the state names. A path is named from the working directory, which is the home, or from
// the root. The owner of a path the machine's user holds is named after the account a guest was made by, so no case
// says it. What it reads of a machine is the owner and the mode of every path the state names one of.
func Model() program.Model {
	return program.Model{
		Program: "stat",
		Claims: []program.Claim{
			{Shape: "-c %a <path>", Answer: mode},
			{Shape: "-c %U:%a <path>", Answer: owned},
		},
		Observe: observe,
	}
}

func observe(state program.State) []string {
	named := slices.Sorted(maps.Keys(state.Modes))
	for at := range state.Owners {
		if _, seen := state.Modes[at]; !seen {
			named = append(named, at)
		}
	}
	slices.Sort(named)
	seen := make([]string, 0, len(named))
	for _, at := range named {
		seen = append(seen, fmt.Sprintf("%s %s:%o", at, state.Owner(at), state.Mode(at).Perm()))
	}
	return seen
}

func mode(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	at := where(state, words["path"])
	if !state.Exists(at) {
		return missing(words["path"]), state
	}
	return program.Answer{Stdout: fmt.Sprintf("%o\n", state.Mode(at).Perm())}, state
}

func owned(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	at := where(state, words["path"])
	switch {
	case !state.Exists(at):
		return missing(words["path"]), state
	}
	name, named := state.Owner(at).Account()
	if !named {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: fmt.Sprintf("%s:%o\n", name, state.Mode(at).Perm())}, state
}

func where(state program.State, named string) string {
	if strings.HasPrefix(named, "/") {
		return path.Clean(named)
	}
	return path.Join(state.Home, named)
}

func missing(named string) program.Answer {
	return program.Answer{Stderr: "stat: cannot statx '" + named + "': No such file or directory\n", Exit: 1}
}
