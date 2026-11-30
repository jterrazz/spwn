package configuration

import "path/filepath"

// value: the names the program is known by on a computer, said once: the command it answers to, the folder it keeps
// its files under in each root the system gives it, the socket its engine answers on inside that folder, the lock
// that says which engine holds that socket, the folder inside it that holds the machines its engine runs, and the
// service its secrets are kept under in the keychain. None is the name of the released program, which keeps its own
// until the swap.
const (
	Program  = "spwn-next"
	Leaf     = "spwn-next"
	Socket   = "engine.sock"
	Lock     = "engine.lock"
	Machines = "vms"
	Keychain = "sh.spwn.next"
)

// invariant: the folder of the program's state is the leaf under `.local/state` in the home, and the home alone
// places it: no other variable moves it. A home that is not absolute, or not written clean, gives none.
func State(variable func(name string) (string, bool)) string {
	if home, set := variable("HOME"); set && filepath.IsAbs(home) && filepath.Clean(home) == home {
		return filepath.Join(home, ".local", "state", Leaf)
	}
	return ""
}
