package gitsigning_test

import (
	"testing"

	"spwn.sh/core/plugin/specs/effecttest"
	gitsigning "spwn.sh/store/plugins/git-signing"
)

func TestSigningSetThenUndoneLeavesEverySystemAsItWas(t *testing.T) {
	effecttest.Proves(t, gitsigning.Effect(), "on", "off")
}

func TestSigningIsOnOrOffAndNothingElse(t *testing.T) {
	if _, err := gitsigning.Effect().Set("maybe"); err == nil || err.Error() != "it is `on` or `off`" {
		t.Errorf("maybe: got %v", err)
	}
}
