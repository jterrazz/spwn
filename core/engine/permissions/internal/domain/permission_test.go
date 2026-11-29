package domain_test

import (
	"testing"

	"spwn.sh/core/engine/permissions/internal/domain"
)

func TestOnlyMacOSAsksForConsents(t *testing.T) {
	if asked := domain.Asked("Darwin\n"); len(asked) != 3 || asked[0].Name != "accessibility" || !asked[0].Required || asked[1].Required {
		t.Errorf("macOS: %+v", asked)
	}
	for _, system := range []string{"Linux\n", "", "sh: uname: not found"} {
		if asked := domain.Asked(system); asked != nil {
			t.Errorf("%q asks for %+v", system, asked)
		}
	}
}

func TestAPermissionNeedsItsOwnerOnlyWhenRequiredAndNotGiven(t *testing.T) {
	for _, c := range []struct {
		required bool
		answer   string
		needs    bool
	}{
		{true, "true\n", false},
		{true, "false\n", true},
		{true, "", true},
		{true, "execution error: not allowed", true},
		{false, "false\n", false},
	} {
		if got := domain.NeedsYou(domain.Permission{Required: c.required}, domain.Granted(c.answer)); got != c.needs {
			t.Errorf("required %v, answered %q: needs its owner %v, want %v", c.required, c.answer, got, c.needs)
		}
	}
}
