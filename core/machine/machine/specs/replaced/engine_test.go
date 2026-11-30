package replaced_test

import (
	"slices"
	"testing"

	"spwn.sh/core/machine/machine"
)

// invariant: the released engine is asked at the socket in the folder of its state, under `XDG_STATE_HOME` when it
// is absolute, else under `.local/state` of the home, and at the socket its variable names when absolute; a relative
// place is never asked, and the place that answered is the one named.
func TestTheReleasedEngineIsAskedAtThePlacesOfItsSocket(t *testing.T) {
	for _, c := range []struct {
		does string
		env  map[string]string
		want []string
	}{
		{"the home alone", map[string]string{"HOME": "/Users/owner"}, []string{"/Users/owner/.local/state/station/engine.sock"}},
		{"a root of state", map[string]string{"HOME": "/Users/owner", "XDG_STATE_HOME": "/Volumes/state"}, []string{"/Volumes/state/station/engine.sock"}},
		{"a relative root of state", map[string]string{"HOME": "/Users/owner", "XDG_STATE_HOME": "state"}, []string{"/Users/owner/.local/state/station/engine.sock"}},
		{"its own variable", map[string]string{"HOME": "/Users/owner", "STATION_ENGINE_SOCKET": "/tmp/engine.sock"}, []string{"/tmp/engine.sock", "/Users/owner/.local/state/station/engine.sock"}},
		{"a relative variable", map[string]string{"HOME": "/Users/owner", "STATION_ENGINE_SOCKET": "engine.sock"}, []string{"/Users/owner/.local/state/station/engine.sock"}},
		{"no home", map[string]string{}, nil},
	} {
		var asked []string
		released := machine.ReleasedEngine(func(name string) (string, bool) {
			value, set := c.env[name]
			return value, set
		}, func(path string) bool {
			asked = append(asked, path)
			return false
		})
		if place, answers := released(); answers || place != "" || !slices.Equal(asked, c.want) {
			t.Errorf("%s: answered %q %v after asking %q, want nothing after asking %q", c.does, place, answers, asked, c.want)
		}
	}
	released := machine.ReleasedEngine(func(name string) (string, bool) {
		return map[string]string{"HOME": "/Users/owner"}[name], name == "HOME"
	}, func(path string) bool { return path == "/Users/owner/.local/state/station/engine.sock" })
	if place, answers := released(); !answers || place != "/Users/owner/.local/state/station/engine.sock" {
		t.Errorf("a released engine that listens: %q %v, want its socket", place, answers)
	}
}
