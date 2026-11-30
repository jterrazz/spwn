package terminal

import (
	"fmt"

	system "spwn.sh/core/engine/system/contract"
)

// value: how the name of a terminal is written from its session: the id of the session, then the device of the
// terminal, so two terminals are two names, every process of one terminal is one, and a terminal opened again on a
// device another left is a new name.
const sessionName = "s%d-t%d"

// invariant: the name `use` keeps a terminal's machine under: the one the configuration gives, else the one read from
// the session of the terminal the command runs in; none, empty, for a command that runs in no terminal, which has no
// `use` and runs on This Mac.
func Named(given string, sessions system.Sessions) string {
	if given != "" {
		return given
	}
	session, found := sessions.Here()
	if !found {
		return ""
	}
	return fmt.Sprintf(sessionName, session.ID, session.Device)
}

// invariant: a name read from a session is gone once that session is; a name the configuration gave, or any other,
// is never gone, since nothing says when its terminal ends.
func Gone(sessions system.Sessions) func(name string) bool {
	return func(name string) bool {
		var id int
		var device uint64
		if read, err := fmt.Sscanf(name, sessionName, &id, &device); err != nil || read != 2 || fmt.Sprintf(sessionName, id, device) != name {
			return false
		}
		return !sessions.Alive(id)
	}
}
