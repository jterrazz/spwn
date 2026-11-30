package replaced

import "path/filepath"

// value: the variable the released Spwn reads the place of its engine's socket from, which wins over its folder.
const socketVariable = "STATION_ENGINE_SOCKET"

// invariant: the places the released Spwn's engine answers at, as the owner's environment names them: the socket in
// the folder of its state, under `XDG_STATE_HOME` when that is an absolute path, else under `.local/state` of the
// home, and the socket its variable names, when that is an absolute path. A place that cannot be read is no place.
func Sockets(variable func(name string) (string, bool)) []string {
	var places []string
	if named, set := variable(socketVariable); set && filepath.IsAbs(named) {
		places = append(places, filepath.Clean(named))
	}
	root := ""
	if state, set := variable("XDG_STATE_HOME"); set && filepath.IsAbs(state) {
		root = state
	} else if home, set := variable("HOME"); set && filepath.IsAbs(home) {
		root = filepath.Join(home, ".local", "state")
	}
	if root != "" {
		places = append(places, filepath.Join(root, "station", "engine.sock"))
	}
	return places
}
