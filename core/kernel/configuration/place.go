package configuration

// value: the names the program is known by on a computer, said once: the folder it keeps its files under in each
// root the system gives it, the socket its engine answers on inside that folder, and the service its secrets are
// kept under in the keychain. None is the name of the program: the release this tree replaces keeps that one.
const (
	Leaf     = "spwn-next"
	Socket   = "engine.sock"
	Keychain = "sh.spwn.next"
)
