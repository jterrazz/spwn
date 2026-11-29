package domain_test

import (
	"testing"

	"spwn.sh/core/failure"
	"spwn.sh/spaces/machine/settings/contract"
	"spwn.sh/spaces/machine/settings/internal/domain"
)

func TestASettingThatListsItsValuesTakesNoOther(t *testing.T) {
	zone := domain.Declared{Name: "timezone", Values: []string{"utc", "europe/paris"}}
	if err := domain.Accept(zone, "utc"); err != nil {
		t.Errorf("a listed value: %v", err)
	}
	if err := domain.Accept(zone, "mars"); failure.From(err).Mode.Code != contract.BadValue.Code {
		t.Errorf("an unlisted value: %v, want %s", err, contract.BadValue.Code)
	}
	if err := domain.Accept(domain.Declared{Name: "hostname"}, "anything"); err != nil {
		t.Errorf("a setting that lists no value: %v", err)
	}
}

func TestASettingIsNamedInLowercaseLettersDigitsAndDashes(t *testing.T) {
	for raw, valid := range map[string]bool{"timezone": true, "dock-size": true, "": false, "../etc": false, "Time": false} {
		if _, err := domain.Named(raw); (err == nil) != valid {
			t.Errorf("%q: %v, want valid=%v", raw, err, valid)
		}
	}
}
