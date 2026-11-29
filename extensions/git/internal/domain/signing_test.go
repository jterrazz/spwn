package domain_test

import (
	"testing"

	"spwn.sh/extensions/git/internal/domain"
)

func TestSigningIsOnOrOffAndNothingElse(t *testing.T) {
	if steps, err := domain.Signing("on"); err != nil || len(steps) != 2 {
		t.Errorf("on: got %+v, %v", steps, err)
	}
	if steps, err := domain.Signing("off"); err != nil || len(steps) != 1 || steps[0].Does != "sign no commit" {
		t.Errorf("off: got %+v, %v", steps, err)
	}
	if _, err := domain.Signing("maybe"); err == nil || err.Error() != "it is `on` or `off`" {
		t.Errorf("maybe: got %v", err)
	}
}
