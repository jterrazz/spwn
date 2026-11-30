package getent

import (
	"fmt"
	"slices"

	"spwn.sh/specs/systems/program"
)

// value: `getent passwd`, as far as a case has said what it answers: the line of an account the state knows, its
// group the number of the account and its comment its name, as root's are. The machine's own user is named after the
// account a guest was made by, and an account that is not there prints nothing and exits 2, which no case can say, so
// both are unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "getent",
		Claims:  []program.Claim{{Shape: "passwd <name>", Answer: account}},
	}
}

func account(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	at := slices.IndexFunc(state.Users, func(user program.User) bool { return user.Name == words["name"] })
	if at < 0 {
		return program.Answer{Unproven: true}, state
	}
	user := state.Users[at]
	return program.Answer{Stdout: fmt.Sprintf("%s:x:%d:%d:%s:%s:%s\n", user.Name, user.UID, user.UID, user.Name, user.Home, user.Shell)}, state
}
