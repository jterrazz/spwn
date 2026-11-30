package aptget

import (
	"slices"

	"spwn.sh/specs/systems/program"
)

// value: `apt-get install`, the way of the store's `apt` methods, as far as a case has said what it answers: run as the
// machine's user, it is refused before it reads what it is asked for, since the lock of dpkg is root's, and nothing
// changes; run as root, a package the system holds at its archive's newest is installed already, and it says nothing.
// An install as root of a package the system does not hold, or holds an older version of, is unproven: its streams
// carry dpkg's progress, which no case can say, and a name its archive lacks needs the archive in the state. It reads nothing of a machine; what the packages are is read by
// `dpkg-query`.
func Model() program.Model {
	return program.Model{
		Program: "apt-get",
		Claims: []program.Claim{
			{Shape: "install -y -qq <name>", Answer: refused},
			{Shape: "install -y -qq <name>", As: program.AsRoot, Answer: installed},
		},
	}
}

const unlocked = "E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\n" +
	"E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n"

func refused(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	return program.Answer{Stderr: unlocked, Exit: 100}, state
}

func installed(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	if _, held := state.Packages[words["name"]]; held && !slices.Contains(state.Upgradable, words["name"]) {
		return program.Answer{}, state
	}
	return program.Answer{Unproven: true}, state
}
