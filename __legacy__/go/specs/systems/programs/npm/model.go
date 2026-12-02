package npm

import (
	"path"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: where npm keeps the token of its registry, under the home, and the key it writes it under; the key its cache
// is set by, and the folder of the home it keeps its cache in when nothing sets it.
const (
	npmrc    = ".npmrc"
	key      = "//registry.npmjs.org/:_authToken="
	cacheKey = "cache"
	cache    = ".npm"
)

// value: npm, as far as a case has said what it answers: `whoami --logs-max=0`, the account the registry takes the
// token of the home's `.npmrc` as, with no file of logs written, so nothing it prints names a moment. With no token it
// needs a sign-in, a token the registry refuses is a 401, each exiting 1; a token the state says the registry takes
// prints its account. And `config get cache`, the whole path of the folder it keeps its cache in.
func Model() program.Model {
	return program.Model{
		Program: "npm",
		Claims: []program.Claim{
			{Shape: "whoami --logs-max=0", Answer: whoami},
			{Shape: "config get cache", Answer: cached},
		},
	}
}

// invariant: the cache is the `cache=` of the home's `.npmrc`, a path that opens with `~/` read below the home and a
// whole path as it is, each made clean; with no such line it is `.npm` under the home. Any other value, relative or
// naming a variable, is unproven. Every run of npm makes the folder of its cache and the `_logs` folder in it, where
// it writes a log of the run, named by its moment; no case reads that log, so the state holds the folders alone.
func cached(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	at, said := setting(state.Files[state.Home+"/"+npmrc], cacheKey)
	switch {
	case !said:
		at = path.Join(state.Home, cache)
	case strings.HasPrefix(at, "~/"):
		at = path.Join(state.Home, at[2:])
	case path.IsAbs(at) && !strings.Contains(at, "$"):
		at = path.Clean(at)
	default:
		return program.Answer{Unproven: true}, state
	}
	next := state.Clone()
	if next.Folders == nil {
		next.Folders = map[string]bool{}
	}
	next.Folders[at], next.Folders[at+"/_logs"] = true, true
	return program.Answer{Stdout: at + "\n"}, next
}

// value: the value of a key of an `.npmrc`, the last line that sets it, spaces around the `=` and the value dropped.
func setting(file, name string) (string, bool) {
	value, said := "", false
	for line := range strings.SplitSeq(file, "\n") {
		key, rest, found := strings.Cut(line, "=")
		if found && strings.TrimSpace(key) == name {
			value, said = strings.TrimSpace(rest), true
		}
	}
	return value, said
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
