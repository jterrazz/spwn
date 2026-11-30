package domain_test

import (
	"strings"
	"testing"

	"spwn.sh/extensions/accounts/internal/domain"
)

var (
	signedOut = domain.Mark{Exit: 1, Says: "ENEEDAUTH"}
	expired   = domain.Mark{Exit: 1, Says: "E401"}
)

func TestTheProvidersOwnProgramDecides(t *testing.T) {
	for _, read := range []struct {
		exit    int
		printed string
		state   domain.State
		who     string
	}{
		{0, "ada\n", domain.SignedIn, "ada"},
		{0, "ada@example.com\n", domain.SignedIn, "a…@example.com"},
		{1, "npm error code E401\n", domain.Expired, ""},
		{1, "npm error code ENEEDAUTH\n", domain.SignedOut, ""},
		{1, "npm error code ECONNREFUSED\n", domain.Unread, ""},
		{127, "", domain.Unread, ""},
	} {
		if state, who := domain.Read(read.exit, read.printed, signedOut, expired); state != read.state || who != read.who {
			t.Errorf("exit %d printing %q: got %s, %q", read.exit, read.printed, state, who)
		}
	}
}

// invariant: a provider's program that prints anything but an account's name, a token above all, is signed in with
// its account withheld whole: no letter of what it printed is kept.
func TestWhatIsNoAccountsNameIsWithheldWhole(t *testing.T) {
	for _, printed := range []string{
		"gho_PLANTEDSECRET0000000000000000000000",
		"github_pat_11PLANTEDSECRET",
		"npm_PLANTEDSECRET00000000000000000000",
		"ada\ngho_PLANTEDSECRET",
		"Bearer PLANTEDSECRET",
		strings.Repeat("a", 65),
		"0f3a9c5e8d7b6a4f3e2d1c0b9a8f7e6d5c4b3a29",
		"7F3A9C00-1111-4222-8333-7F3A9C7F3A9C",
		"7f3a9c00-1111-4222-8333-7f3a9c7f3a9c",
		"0f3a9c5e8d7b6a4f3e2d1c0b9a8f7e6d",
		"ada-0f3a9c5e8d7b6a4f3e2d1c0b9a8f7e6d5c4b",
	} {
		state, who := domain.Read(0, printed, signedOut, expired)
		if state != domain.SignedIn || who != "" {
			t.Errorf("%q: got %s, %q", printed, state, who)
		}
	}
}
