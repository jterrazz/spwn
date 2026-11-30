package domain_test

import (
	"slices"
	"testing"

	"spwn.sh/core/engine/permissions/internal/domain"
)

// invariant: the program asks of its Mac the four of the Permissions page, by the names the page shows, Local
// Network alone required.
func TestTheProgramAsksThePagesFour(t *testing.T) {
	var names []string
	for _, p := range domain.Program {
		names = append(names, p.Name)
		if p.Required != (p.Name == "Local Network") {
			t.Errorf("%s: required %v", p.Name, p.Required)
		}
	}
	if want := []string{"Local Network", "Open at login", "Notifications", "Touch ID"}; !slices.Equal(names, want) {
		t.Errorf("the program asks %q, want %q", names, want)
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
		{domain.NotAsked, domain.NotAsked},
		{domain.NotRead, domain.NotRead},
		{"", domain.NotRead},
		{"approved", domain.NotRead},
		{"true", domain.NotRead},
		{"Granted", domain.NotRead},
		{"Not asked", domain.NotRead},
	} {
		if got := domain.Said(c.state); got != c.said {
			t.Errorf("%q reads %q, want %q", c.state, got, c.said)
		}
	}
}
