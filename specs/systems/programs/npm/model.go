package npm

import (
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: where npm keeps the token of its registry, under the home, and the key it writes it under.
const (
	npmrc = ".npmrc"
	key   = "//registry.npmjs.org/:_authToken="
)

// value: npm, as far as a case has said what it answers: `whoami --logs-max=0`, the account the registry takes the
// token of the home's `.npmrc` as, with no file of logs written, so nothing it prints names a moment. With no token it
// needs a sign-in, a token the registry refuses is a 401, each exiting 1; a token the state says the registry takes
// prints its account. It reads nothing of a machine it writes.
func Model() program.Model {
	return program.Model{
		Program: "npm",
		Claims:  []program.Claim{{Shape: "whoami --logs-max=0", Answer: whoami}},
	}
}

func whoami(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	token := kept(state.Files[state.Home+"/"+npmrc])
	if token == "" {
		return program.Answer{Stderr: "npm error code ENEEDAUTH\nnpm error need auth This command requires you to be logged in to https://registry.npmjs.org/\nnpm error need auth You need to authorize this machine using `npm adduser`\n", Exit: 1}, state
	}
	if account, taken := state.Signed[token]; taken {
		return program.Answer{Stdout: account + "\n"}, state
	}
	return program.Answer{Stderr: "npm error code E401\nnpm error 401 Unauthorized - GET https://registry.npmjs.org/-/whoami\n", Exit: 1}, state
}

func kept(file string) string {
	for line := range strings.SplitSeq(file, "\n") {
		if value, found := strings.CutPrefix(strings.TrimSpace(line), key); found {
			return value
		}
	}
	return ""
}
