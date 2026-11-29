package contracttest

import (
	"testing"

	"spwn.sh/core/machine/engine/internal/application/contract"
)

// invariant: every adapter of Configuration passes this suite, the fake included. open answers a source with no
// file; written, one whose file holds the section `engine` with `hypervisor: stub`; and both hold the one variable
// `SPWN_SUITE_KEY=value`.
func Configuration(t *testing.T, open func(t *testing.T, written bool) contract.Configuration) {
	t.Run("no file is no section", func(t *testing.T) {
		if file, err := open(t, false).File(); err != nil || len(file) != 0 {
			t.Errorf("got %v, %v", file, err)
		}
	})
	t.Run("a file is its sections, each its keys as written", func(t *testing.T) {
		file, err := open(t, true).File()
		if err != nil || len(file) != 1 || file["engine"]["hypervisor"] != "stub" {
			t.Errorf("got %v, %v", file, err)
		}
	})
	t.Run("a variable that is set is answered, and one that is not is not", func(t *testing.T) {
		source := open(t, false)
		if value, set := source.Variable("SPWN_SUITE_KEY"); !set || value != "value" {
			t.Errorf("a variable that is set: got %q, %v", value, set)
		}
		if _, set := source.Variable("SPWN_SUITE_ABSENT"); set {
			t.Error("a variable nobody set was answered")
		}
	})
}
