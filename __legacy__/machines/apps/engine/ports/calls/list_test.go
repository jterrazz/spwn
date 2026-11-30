package calls

import (
	"context"
	"strconv"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

// value: macbook, which holds dev and mini, beside three other Macs:
// sam-mac-mini, which answers to mac-mini and holds dev, sam-mini, which
// answers to mini and holds dev too, and air, which holds other.
func twoMacsResolver() call.Resolver {
	computers := map[string]string{"sam-mac-mini": "sam-mac-mini", "mac-mini": "sam-mac-mini", "sam-mini": "sam-mini", "mini": "sam-mini", "air": "air"}
	own := map[string]bool{"dev": true, "mini": true}
	return call.Resolver{
		This: machine.Ref{Name: "macbook"},
		Kind: machine.Computer,
		Computer: func(name string) (string, bool) {
			full, known := computers[name]
			return full, known
		},
		VM: func(name string) bool { return own[name] },
		Holder: func(_ context.Context, vm string) (string, error) {
			if vm == "other" {
				return "air", nil
			}
			return "", call.NoMachine(vm)
		},
	}
}

func TestOfIsResolvedAsAnAddressAndNeverMatchedByAPartOfAMacsName(t *testing.T) {
	// invariant: `Of` goes through the Resolver: the bare name is this Mac's
	// own VM before another Mac's VM and before a Mac's short name,
	// `<vm>.<mac>` is that Mac's alone, a Mac is named in full or by its
	// short name, and a VM named as the end of a Mac's name is never that
	// Mac. A name no machine bears lists nothing.
	share := func(vm string, port int) []ports.SharedPort { return []ports.SharedPort{{VM: vm, GuestPort: port}} }
	all := ports.AllMachines{Macs: []ports.MacPorts{
		{Name: "sam-mac-mini", Shared: share("dev", 3000)},
		{Name: "sam-mini", Shared: share("dev", 3500)},
		{Name: "book", ThisMac: true, Shared: append(share("dev", 4000), share("mini", 4500)...)},
		{Name: "air", Shared: share("other", 5000)},
	}}
	d := Deps{Resolve: twoMacsResolver().Resolve}
	for typed, want := range map[string]string{
		"dev": "book:4000", "dev.macbook": "book:4000", "dev.sam-mac-mini": "sam-mac-mini:3000", "dev.mac-mini": "sam-mac-mini:3000",
		"dev.air": "", "other": "air:5000", "nope.sam-mac-mini": "", "nope": "",
		"mini": "book:4500", "mini.sam-mac-mini": "", "mini.sam-mini": "", "dev.mini": "sam-mini:3500",
		"sam-mac-mini": "sam-mac-mini:3000", "mac-mini": "sam-mac-mini:3000", "sam-mini": "sam-mini:3500", "macbook": "book:4000+4500",
	} {
		scope, held, err := d.scope(context.Background(), typed)
		if err != nil {
			t.Errorf("%q is refused: %v", typed, err)
			continue
		}
		got := ""
		if of := ports.Of(all, scope).Macs; held && len(of) == 1 {
			shared := make([]string, len(of[0].Shared))
			for i, s := range of[0].Shared {
				shared[i] = strconv.Itoa(s.GuestPort)
			}
			got = of[0].Name + ":" + strings.Join(shared, "+")
		} else if len(of) > 1 {
			t.Errorf("%q lists %d Macs", typed, len(of))
		}
		if got != want {
			t.Errorf("%q is scoped to %q; want %q", typed, got, want)
		}
	}
}

func TestOfRefusesANameTwoMacsHoldRatherThanGuessOne(t *testing.T) {
	f := twoMacsResolver()
	f.Holder = func(_ context.Context, vm string) (string, error) {
		return "", call.Ambiguous(vm, []string{"sam-mini", "air"}, nil)
	}
	if _, held, err := (Deps{Resolve: f.Resolve}).scope(context.Background(), "twice"); err == nil || held {
		t.Fatalf("a name two Macs hold is scoped (held %v, err %v)", held, err)
	}
}
