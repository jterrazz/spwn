package machine_test

import (
	"errors"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
)

// invariant: a parse reads the one dot alone: case and characters pass as
// written, and a name no machine bears is refused later, as unknown.

func TestAnAddressIsABareNameOrOneVMOfOneComputer(t *testing.T) {
	for _, c := range []struct {
		in   string
		want machine.Ref
	}{
		{"development-linux", machine.Ref{Name: "development-linux"}},
		{"development-linux.mini", machine.Ref{Name: "development-linux", On: "mini"}},
		{"mini", machine.Ref{Name: "mini"}},
		{"Development-Linux.Mini", machine.Ref{Name: "Development-Linux", On: "Mini"}},
		{"dev_1@x.mini", machine.Ref{Name: "dev_1@x", On: "mini"}},
	} {
		got, err := machine.ParseAddress(c.in)
		if err != nil || got != c.want {
			t.Errorf("ParseAddress(%q) = %+v, %v; want %+v", c.in, got, err, c.want)
		}
		if got.Address() != c.in {
			t.Errorf("%+v.Address() = %q, want %q", got, got.Address(), c.in)
		}
	}
}

func TestAnAddressWithAnEmptyHalfOrASecondDotIsRefused(t *testing.T) {
	for _, in := range []string{"", ".", "development-linux.", ".mini", "a.b.c", "mini.tail1234.ts.net"} {
		_, err := machine.ParseAddress(in)
		var bad *machine.BadAddressError
		if !errors.As(err, &bad) || bad.Address != in {
			t.Errorf("ParseAddress(%q) = %v, want a BadAddressError", in, err)
		}
	}
}
