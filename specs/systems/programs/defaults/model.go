package defaults

import "spwn.sh/specs/systems/program"

// value: the login window's file of the Mac.
const loginWindow = "/Library/Preferences/com.apple.loginwindow"

// value: `defaults read` of the login window, as far as a case has said what it answers: the account the Mac logs in
// at its start, on a line of its own. A Mac that logs no account in is unproven: macOS says so with the moment and the
// process it printed from, which no case can hold. What it reads of a machine is that account.
func Model() program.Model {
	return program.Model{
		Program: "defaults",
		Claims:  []program.Claim{{Shape: "read " + loginWindow + " autoLoginUser", Answer: loginUser}},
		Observe: func(state program.State) []string { return []string{"autoLoginUser=" + state.LoginUser} },
	}
}

func loginUser(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.LoginUser == "" {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stdout: state.LoginUser + "\n"}, state
}
