package replaced_test

import (
	"path/filepath"
	"slices"
	"testing"

	"spwn.sh/core/machine/machine"
)

// invariant: the released engine is asked at the socket its variable names when that is absolute, then at the socket
// in the folder of its state, under `.local/state` of the home; a relative place and a home that places nothing are
// never asked, and the place that answered is the one named.
func TestTheReleasedEngineIsAskedAtThePlacesOfItsSocket(t *testing.T) {
	home := t.TempDir()
	own := filepath.Join(t.TempDir(), "engine.sock")
	theirs := filepath.Join(home, ".local", "state", "station", "engine.sock")
	for _, c := range []struct {
		does string
		env  map[string]string
		want []string
	}{
		{"the home alone", map[string]string{"HOME": home}, []string{theirs}},
		{"its own variable", map[string]string{"HOME": home, "STATION_ENGINE_SOCKET": own}, []string{own, theirs}},
		{"a relative variable", map[string]string{"HOME": home, "STATION_ENGINE_SOCKET": "engine.sock"}, []string{theirs}},
		{"a relative home", map[string]string{"HOME": "owner"}, nil},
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
		return home, name == "HOME"
	}, func(path string) bool { return path == theirs })
	if place, answers := released(); !answers || place != theirs {
		t.Errorf("a released engine that listens: %q %v, want %q", place, answers, theirs)
	}
}
