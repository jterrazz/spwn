package domain_test

import (
	"errors"
	"testing"

	"spwn.sh/core/machine/overview/contract"
	"spwn.sh/core/machine/overview/internal/domain"
)

func TestACheckThatCannotBeReadIsAFinding(t *testing.T) {
	want := contract.Finding{Check: "lights", Says: "this check could not be read: the room is dark", Repair: "read the overview again, and report the check if it stays unread"}
	if got := domain.Unread("lights", errors.New("the room is dark")); got != want {
		t.Errorf("got %+v", got)
	}
}
