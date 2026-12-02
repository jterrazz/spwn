package domain_test

import (
	"errors"
	"strings"
	"testing"

	"spwn.sh/core/kernel/secret"
	"spwn.sh/core/machine/overview/contract"
	"spwn.sh/core/machine/overview/internal/domain"
)

func TestALineThatCannotBeReadSaysWhy(t *testing.T) {
	want := contract.Line{Page: "lamp", Title: "Lamp", Says: "could not be read: the room is dark"}
	if got := domain.Unsaid("lamp", "Lamp", errors.New("the room is dark")); got != want {
		t.Errorf("got %+v", got)
	}
}

func TestALineThatCannotBeReadSaysNoSecretOfWhy(t *testing.T) {
	token := "g" + "hp_" + strings.Repeat("A1b2C3d4E5", 4)
	want := contract.Line{Page: "lamp", Title: "Lamp", Says: "could not be read: the registry refused " + secret.Marker}
	if got := domain.Unsaid("lamp", "Lamp", errors.New("the registry refused "+token)); got != want {
		t.Errorf("got %+v", got)
	}
}
