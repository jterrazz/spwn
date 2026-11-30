package domain_test

import (
	"slices"
	"testing"

	"spwn.sh/core/machine/machinefile/internal/domain"
)

func TestAFileIsPlannedWholeOrNotAtAll(t *testing.T) {
	keys, err := domain.Ordered([]string{"wall", "door"}, []string{"door", "wall", "roof"})
	if err != nil || !slices.Equal(keys, []string{"door", "wall"}) {
		t.Errorf("owned keys: got %v, %v", keys, err)
	}
	if _, err := domain.Ordered([]string{"wall", "moat"}, []string{"wall"}); err == nil || err.Error() != "machinefile.unknown-key: moat" {
		t.Errorf("a key nothing owns: got %v", err)
	}
}
