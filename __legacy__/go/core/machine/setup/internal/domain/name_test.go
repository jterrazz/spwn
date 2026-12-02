package domain_test

import (
	"strings"
	"testing"

	"spwn.sh/core/machine/setup/internal/domain"
)

func TestANameIsAWordEveryDeviceTakesAsItIs(t *testing.T) {
	for _, name := range []string{"macbook", "mac-mini", "m2", strings.Repeat("a", 63)} {
		if !domain.Sound(name) {
			t.Errorf("%q is refused", name)
		}
	}
	for _, name := range []string{"", "MacBook", "2mac", "mac-", "-mac", "mac mini", "mac.local", "mac/mini", "../mac", strings.Repeat("a", 64), "macé"} {
		if domain.Sound(name) {
			t.Errorf("%q is taken", name)
		}
	}
}
