package domain_test

import (
	"testing"

	"spwn.sh/core/engine/navigation/internal/domain"
)

// invariant: a name the tree writes is the name the read of a page takes apart, and nothing else is one.
func TestANameIsTakenApartAsItWasWritten(t *testing.T) {
	name := domain.Named("dev", "disk")
	if name != "machine/dev/disk" {
		t.Fatalf("the page of a machine is named %q", name)
	}
	if machine, id, known := domain.Parsed(name); !known || machine != "dev" || id != "disk" {
		t.Errorf("%s is read as %q, %q, %v", name, machine, id, known)
	}
	for _, stranger := range []string{"", "machine", "machine/dev", "agent/dev/disk", "machine//disk", "machine/dev/", "machine/dev/disk/more"} {
		if _, _, known := domain.Parsed(stranger); known {
			t.Errorf("%q is read as a page of a machine", stranger)
		}
	}
}
