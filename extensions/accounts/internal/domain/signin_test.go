package domain_test

import (
	"testing"

	"spwn.sh/extensions/accounts/internal/domain"
)

func TestTheProvidersOwnProgramDecides(t *testing.T) {
	for _, read := range []struct {
		exit, expired int
		printed       string
		state         domain.State
		who           string
	}{
		{0, 4, "ada\n", domain.SignedIn, "ada"},
		{0, 4, "ada@example.com\n", domain.SignedIn, "a…@example.com"},
		{4, 4, "token expired", domain.Expired, ""},
		{1, 4, "", domain.SignedOut, ""},
		{127, 0, "", domain.SignedOut, ""},
	} {
		if state, who := domain.Read(read.exit, read.expired, read.printed); state != read.state || who != read.who {
			t.Errorf("exit %d of a provider that expires with %d: got %s, %q", read.exit, read.expired, state, who)
		}
	}
}
