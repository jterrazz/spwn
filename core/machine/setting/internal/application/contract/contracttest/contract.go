package contracttest

import (
	"slices"
	"testing"

	"spwn.sh/core/machine/setting/internal/application/contract"
	"spwn.sh/core/machine/setting/internal/domain"
)

// invariant: every adapter passes this suite, the fake included. open answers a shelf that declares exactly the
// settings it is given, and values that hold nothing.
func Contract(t *testing.T, open func(t *testing.T, declared ...domain.Declared) (contract.Shelf, contract.Values)) {
	zone := domain.Declared{Name: "timezone", Values: []string{"utc", "europe/paris"}}

	t.Run("a declared setting is found with the values it takes", func(t *testing.T) {
		shelf, _ := open(t, zone)
		declared, found, err := shelf.Setting("timezone")
		if err != nil || !found || declared.Name != "timezone" || !slices.Equal(declared.Values, zone.Values) {
			t.Errorf("got %+v, %v, %v", declared, found, err)
		}
	})
	t.Run("a setting nothing declares is not found", func(t *testing.T) {
		shelf, _ := open(t, zone)
		if _, found, err := shelf.Setting("hostname"); err != nil || found {
			t.Errorf("got %v, %v", found, err)
		}
	})
	t.Run("a value is read back for its machine alone", func(t *testing.T) {
		_, values := open(t)
		if err := values.Set("dev", "timezone", "utc"); err != nil {
			t.Fatal(err)
		}
		if err := values.Set("dev", "timezone", "europe/paris"); err != nil {
			t.Fatal(err)
		}
		if value, set, err := values.Get("dev", "timezone"); err != nil || !set || value != "europe/paris" {
			t.Errorf("on its machine: %q, %v, %v", value, set, err)
		}
		if _, set, err := values.Get("lab", "timezone"); err != nil || set {
			t.Errorf("on another machine: %v, %v", set, err)
		}
	})
	t.Run("a value taken back is no longer set", func(t *testing.T) {
		_, values := open(t)
		if err := values.Set("dev", "timezone", "utc"); err != nil {
			t.Fatal(err)
		}
		if err := values.Unset("dev", "timezone"); err != nil {
			t.Fatal(err)
		}
		if _, set, err := values.Get("dev", "timezone"); err != nil || set {
			t.Errorf("got %v, %v", set, err)
		}
	})
}
