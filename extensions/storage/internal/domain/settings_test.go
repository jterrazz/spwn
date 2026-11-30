package domain_test

import (
	"testing"

	"spwn.sh/extensions/storage/internal/domain"
)

// invariant: the place is read as npm reads it in the cases its model is held to (`specs/systems/programs/npm/cases`),
// and every value npm would read outside those forms is no place.
func TestAPlaceIsReadFromSettingsAsTheToolReadsIt(t *testing.T) {
	for _, c := range []struct {
		settings string
		want     domain.Place
	}{
		{"registry=https://registry.npmjs.org/\n", domain.Place{}},
		{"registry=https://registry.npmjs.org/\ncache=~/.cache/npm\n", domain.Place{Set: true, Below: ".cache/npm"}},
		{"cache = /var/tmp/npm-cache/../npm\n", domain.Place{Set: true, Whole: "/var/tmp/npm"}},
		{"cache=~/a\ncache=~/b\n", domain.Place{Set: true, Below: "b"}},
		{"cache=~/.cache/../npm\n", domain.Place{Set: true, Below: "npm"}},
		{"cache=~/../npm\n", domain.Place{Set: true}},
		{"cache=~/\n", domain.Place{Set: true}},
		{"cache=~\n", domain.Place{Set: true}},
		{"cache=rel/npm\n", domain.Place{Set: true}},
		{"cache=${HOME}/npm\n", domain.Place{Set: true}},
		{"cache=/var/$USER/npm\n", domain.Place{Set: true}},
		{"//registry.npmjs.org/:cache=~/x\n", domain.Place{}},
	} {
		if got := domain.Placed([]byte(c.settings), "cache"); got != c.want {
			t.Errorf("%q: %+v, want %+v", c.settings, got, c.want)
		}
	}
}
