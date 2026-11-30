package gitsigning_test

import (
	"testing"

	gitsigning "spwn.sh/store/plugins/git-signing"
)

func TestSigningIsOnOrOffAndNothingElse(t *testing.T) {
	if _, err := gitsigning.Effect().Set("maybe"); err == nil || err.Error() != "it is `on` or `off`" {
		t.Errorf("maybe: got %v", err)
	}
}
