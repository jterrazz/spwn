package configuration

import "path/filepath"

// value: the names the program is known by on a computer, said once: the command it answers to, the folder it keeps
// its files under in each root the system gives it, the socket its engine answers on inside the folder of its state,
// the lock that says which engine holds that socket, the folder inside the folder of its data that holds the machines
// its engine runs, and the service its secrets are kept under in the keychain. None is the name of the released program, which keeps its own
// until the swap.
const (
	Program  = "spwn-next"
	Leaf     = "spwn-next"
	Socket   = "engine.sock"
	Lock     = "engine.lock"
	Machines = "vms"
	Keychain = "sh.spwn.next"
)

// value: the roots the system gives a program in a home, by their path from it: the root of its state first, then of
// its data, its settings and its caches. A folder beside the leaf in the root of state is another program's, and so is
// the folder of its name in each root.
var Roots = []string{".local/state", ".local/share", ".config", ".cache"}

// value: the version the program was built as, which a release sets as it links it; `dev` is a build of the sources.
var Version = "dev"

// invariant: the folder of the program's state is the leaf under `.local/state` in the home, and the home alone
// places it: no other variable moves it. A home that is not absolute, or not written clean, gives none.
func State(variable func(name string) (string, bool)) string {
	return placed(variable, "state")
}

// invariant: the folder of the program's data, which holds the folder of the machines its engine runs, is the leaf
// under `.local/share` in the home, placed as the state is: by the home alone.
func Data(variable func(name string) (string, bool)) string {
	return placed(variable, "share")
}

// invariant: the login keychain of the account a Mac runs the program as is the file macOS keeps under its home,
// placed by the home alone, as the state is: a home that is not absolute, or not written clean, gives none.
func LoginKeychain(variable func(name string) (string, bool)) string {
	if home, set := variable("HOME"); set && filepath.IsAbs(home) && filepath.Clean(home) == home {
		return filepath.Join(home, "Library", "Keychains", "login.keychain-db")
	}
	return ""
}

// value: the preferences file of the owner, said from his home: under the leaf of `.config`, his file, which the
// program reads and never writes.
func Preferences() string {
	return filepath.Join(".config", Leaf, "preferences.yaml")
}

func placed(variable func(name string) (string, bool), root string) string {
	if home, set := variable("HOME"); set && filepath.IsAbs(home) && filepath.Clean(home) == home {
		return filepath.Join(home, ".local", root, Leaf)
	}
	return ""
}
