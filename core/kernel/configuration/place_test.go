package configuration_test

import (
	"testing"

	"spwn.sh/core/kernel/configuration"
)

// invariant: the folder of the program's state is placed by the home alone, an absolute and clean one: no other
// variable moves it, and a home that is relative or unclean gives none.
func TestTheStateIsPlacedByTheHomeAlone(t *testing.T) {
	for _, c := range []struct {
		does string
		env  map[string]string
		want string
	}{
		{"a home", map[string]string{"HOME": "/Users/ada"}, "/Users/ada/.local/state/spwn-next"},
		{"a root of state beside the home", map[string]string{"HOME": "/Users/ada", "XDG_STATE_HOME": "/elsewhere"}, "/Users/ada/.local/state/spwn-next"},
		{"a relative home", map[string]string{"HOME": "ada"}, ""},
		{"a home with a step back", map[string]string{"HOME": "/Users/ada/../bob"}, ""},
		{"a home with a slash at its end", map[string]string{"HOME": "/Users/ada/"}, ""},
		{"a home with a step in place", map[string]string{"HOME": "/Users/./ada"}, ""},
		{"no home", map[string]string{"XDG_STATE_HOME": "/elsewhere"}, ""},
	} {
		variable := func(name string) (string, bool) {
			value, set := c.env[name]
			return value, set
		}
		if got := configuration.State(variable); got != c.want {
			t.Errorf("%s: %q, want %q", c.does, got, c.want)
		}
	}
}

// invariant: the folder of the program's data, which holds the machines its engine runs, is placed by the home alone,
// under `.local/share`, as the state is: no root of data the system names moves it, and a home that is relative or
// unclean gives none.
func TestTheDataIsPlacedByTheHomeAlone(t *testing.T) {
	for _, c := range []struct {
		does string
		env  map[string]string
		want string
	}{
		{"a home", map[string]string{"HOME": "/Users/ada"}, "/Users/ada/.local/share/spwn-next"},
		{"a root of data beside the home", map[string]string{"HOME": "/Users/ada", "XDG_DATA_HOME": "/elsewhere"}, "/Users/ada/.local/share/spwn-next"},
		{"a relative home", map[string]string{"HOME": "ada"}, ""},
		{"a home with a step back", map[string]string{"HOME": "/Users/ada/../bob"}, ""},
		{"no home", map[string]string{"XDG_DATA_HOME": "/elsewhere"}, ""},
	} {
		variable := func(name string) (string, bool) {
			value, set := c.env[name]
			return value, set
		}
		if got := configuration.Data(variable); got != c.want {
			t.Errorf("%s: %q, want %q", c.does, got, c.want)
		}
	}
}
