package domain_test

import (
	"testing"

	"spwn.sh/core/engine/permissions/internal/domain"
)

// invariant: the program asks the reference's three of its Mac, Local Network alone required.
func TestTheProgramAsksTheReferencesThree(t *testing.T) {
	var names []string
	for _, p := range domain.Program {
		names = append(names, p.Name)
		if p.Required != (p.Name == "local-network") {
			t.Errorf("%s: required %v", p.Name, p.Required)
		}
	}
	if len(names) != 3 || names[0] != "local-network" || names[1] != "open-at-login" || names[2] != "notifications" {
		t.Errorf("the program asks %q", names)
	}
}

// invariant: a state is what a read returned, and every other word is not read: none becomes granted.
func TestAnUnknownStateIsNotReadAndNeverGranted(t *testing.T) {
	for _, c := range []struct {
		state domain.State
		said  domain.State
	}{
		{domain.Granted, domain.Granted},
		{domain.Missing, domain.Missing},
		{domain.NotRead, domain.NotRead},
		{"", domain.NotRead},
		{"approved", domain.NotRead},
		{"true", domain.NotRead},
		{"Granted", domain.NotRead},
	} {
		if got := domain.Said(c.state); got != c.said {
			t.Errorf("%q reads %q, want %q", c.state, got, c.said)
		}
	}
}
