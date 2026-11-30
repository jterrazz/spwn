package configuration

import "path/filepath"

// value: the names the program is known by on a computer, said once: the command it answers to, the folder it keeps
// its files under in each root the system gives it, the socket its engine answers on inside that folder, the lock
// that says which engine holds that socket, and the service its secrets are kept under in the keychain. None is the
// name of the released program, which keeps its own until the swap.
const (
	Program  = "spwn-next"
	Leaf     = "spwn-next"
	Socket   = "engine.sock"
	Lock     = "engine.lock"
	Keychain = "sh.spwn.next"
)

// invariant: the folder of the program's state is the leaf under the root of state the system gives: the variable
// `XDG_STATE_HOME` when it holds an absolute path, else `.local/state` under the home; with neither, there is none.
func State(variable func(name string) (string, bool)) string {
	if root, set := variable("XDG_STATE_HOME"); set && filepath.IsAbs(root) {
		return filepath.Join(root, Leaf)
	}
	if home, set := variable("HOME"); set && filepath.IsAbs(home) {
		return filepath.Join(home, ".local", "state", Leaf)
	}
	return ""
}
