package gh

import (
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: where GitHub's own program keeps its sign-in, under the home: the host, the account and the token, in the
// file it writes when its keyring is not used.
const hosts = ".config/gh/hosts.yml"

// value: GitHub's own program, `gh`, as far as a case has said what it answers: `api user --jq .login`, the account
// the token of its file is taken as. With no file it asks to be signed in and exits 4; a token GitHub refuses is a 401
// and exits 1; a token the state says GitHub takes prints its account. It reads nothing of a machine it writes.
func Model() program.Model {
	return program.Model{
		Program: "gh",
		Claims:  []program.Claim{{Shape: "api user --jq .login", Answer: login}},
	}
}

func login(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	kept, signed := state.Files[state.Home+"/"+hosts]
	if !signed {
		return program.Answer{Stderr: "To get started with GitHub CLI, please run:  gh auth login\nAlternatively, populate the GH_TOKEN environment variable with a GitHub API authentication token.\n", Exit: 4}, state
	}
	if account, taken := state.Signed[token(kept)]; taken {
		return program.Answer{Stdout: account + "\n"}, state
	}
	return program.Answer{Stderr: "HTTP 401: Bad credentials (https://api.github.com/user)\n", Exit: 1}, state
}

func token(file string) string {
	for line := range strings.SplitSeq(file, "\n") {
		if value, found := strings.CutPrefix(strings.TrimSpace(line), "oauth_token: "); found {
			return value
		}
	}
	return ""
}
