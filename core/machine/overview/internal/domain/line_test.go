package domain_test

import (
	"errors"
	"testing"

	"spwn.sh/core/machine/overview/contract"
	"spwn.sh/core/machine/overview/internal/domain"
)

func TestALineThatCannotBeReadSaysWhy(t *testing.T) {
	want := contract.Line{Page: "lamp", Title: "Lamp", Says: "could not be read: the room is dark"}
	if got := domain.Unsaid("lamp", "Lamp", errors.New("the room is dark")); got != want {
		t.Errorf("got %+v", got)
	}
}
