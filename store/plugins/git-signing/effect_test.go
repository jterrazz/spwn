package gitsigning_test

import (
	"testing"

	gitsigning "spwn.sh/store/plugins/git-signing"
)

func TestSigningIsOnOrOffAndNothingElse(t *testing.T) {
	given := gitsigning.Effect()
	if err := given.Sound(); err != nil {
		t.Fatal(err)
	}
	if steps, err := given.Set("on"); err != nil || len(steps) != 2 {
		t.Errorf("on: got %+v, %v", steps, err)
	}
	if steps, err := given.Set("off"); err != nil || len(steps) != 1 || steps[0].Does != "sign no commit" {
		t.Errorf("off: got %+v, %v", steps, err)
	}
	if _, err := given.Set("maybe"); err == nil || err.Error() != "it is `on` or `off`" {
		t.Errorf("maybe: got %v", err)
	}
}
