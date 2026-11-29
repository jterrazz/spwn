package domain_test

import (
	"testing"

	"spwn.sh/spaces/machine/accounts/internal/domain"
)

func TestSigningIsOnOrOff(t *testing.T) {
	if done, err := domain.Signing("dev", "on"); err != nil || done != "commits made on dev are signed with its account" {
		t.Errorf("on: %q, %v", done, err)
	}
	if done, err := domain.Signing("dev", "off"); err != nil || done != "commits made on dev are left unsigned" {
		t.Errorf("off: %q, %v", done, err)
	}
	if _, err := domain.Signing("dev", "maybe"); err == nil {
		t.Error("maybe: taken, want refused")
	}
}
