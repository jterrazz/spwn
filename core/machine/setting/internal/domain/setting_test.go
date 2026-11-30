package domain_test

import (
	"testing"

	"spwn.sh/core/machine/setting/internal/domain"
)

func TestASettingThatListsItsValuesTakesNoOther(t *testing.T) {
	zone := domain.Declared{Name: "timezone", Values: []string{"utc", "europe/paris"}}
	if err := domain.Accept(zone, "utc"); err != nil {
		t.Errorf("a listed value is refused: %v", err)
	}
	if err := domain.Accept(zone, "mars"); err == nil || err.Error() != "settings.bad-value: timezone=mars" {
		t.Errorf("an unlisted value: got %v", err)
	}
	if err := domain.Accept(domain.Declared{Name: "hostname"}, "anything"); err != nil {
		t.Errorf("a setting that lists nothing refuses a value: %v", err)
	}
}

func TestTheEffectSaysEachStepInOrder(t *testing.T) {
	if got := domain.Effect(nil, "kept"); got != "kept" {
		t.Errorf("no step: got %q", got)
	}
	if got := domain.Effect([]string{"stop the clock", "set it"}, "kept"); got != "stop the clock, then set it" {
		t.Errorf("two steps: got %q", got)
	}
}
