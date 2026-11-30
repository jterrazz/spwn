package aptget

import "spwn.sh/specs/systems/program"

// value: `apt-get install`, the way of the store's `apt` methods, as far as a case has said what it answers: run as the
// machine's user, which is how a case runs it, it is refused before it reads what it is asked for, since the lock of
// dpkg is root's, and nothing changes. An install run as the administrator is unproven: no case runs one. It reads
// nothing of a machine; what the packages are is read by `dpkg-query`.
func Model() program.Model {
	return program.Model{
		Program: "apt-get",
		Claims:  []program.Claim{{Shape: "install -y -qq <name>", Answer: refused}},
	}
}

const unlocked = "E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\n" +
	"E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n"

func refused(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	return program.Answer{Stderr: unlocked, Exit: 100}, state
}
