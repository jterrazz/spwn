package replaced

import (
	"path/filepath"

	"spwn.sh/core/kernel/configuration"
)

// value: the variable the released Spwn reads the place of its engine's socket from, which wins over its folder.
const socketVariable = "STATION_ENGINE_SOCKET"

// invariant: the places the released Spwn's engine answers at: the socket its variable names, when that is an
// absolute path, and the socket in the folder of its state, beside the folder of this program's state in the root of
// state the home gives, as configuration places it. A home that places none gives no folder of state.
func Sockets(variable func(name string) (string, bool)) []string {
	var places []string
	if named, set := variable(socketVariable); set && filepath.IsAbs(named) {
		places = append(places, filepath.Clean(named))
	}
	if state := configuration.State(variable); state != "" {
		places = append(places, filepath.Join(filepath.Dir(state), "station", "engine.sock"))
	}
	return places
}
