package calls

import (
	"context"
	"slices"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
)

func (s *Machinist) Resolve(ctx context.Context, address string) (call.Target, error) {
	// invariant: an address typed for a call of this family is resolved by
	// call.Resolver's one resolution, over this Mac's records and All
	// machines: a full address of another Mac is taken only when that Mac
	// lists the VM, since what these calls answer (an ssh command, a pipe)
	// asks that Mac nothing.
	typed, err := machine.ParseAddress(address)
	if err != nil {
		return call.Target{}, err
	}
	cfg, err := s.prefs()
	if err != nil {
		return call.Target{}, err
	}
	records, err := s.records()
	if err != nil {
		return call.Target{}, err
	}
	known := call.Resolver{
		This: machine.Ref{Name: s.thisMac(cfg)},
		Kind: machine.Computer,
		Computer: func(name string) (string, bool) {
			if _, ok := cfg.Macs[name]; ok {
				return name, true
			}
			full := s.o.User + "-" + name
			if _, ok := cfg.Macs[full]; ok && s.o.User != "" {
				return full, true
			}
			return "", false
		},
		VM: func(name string) bool {
			return slices.ContainsFunc(records, func(r model.VMRecord) bool { return r.Name == name })
		},
		Holder: func(ctx context.Context, vm string) (string, error) {
			mac, err := s.holderOf(ctx, vm, "")
			if err == nil && mac == "" {
				err = &model.UnknownMachineError{Name: vm}
			}
			return mac, err
		},
		Holds: func(ctx context.Context, mac, vm string) (bool, error) {
			held, err := s.holderOf(ctx, vm, mac)
			return held != "", err
		},
	}
	return known.Resolve(ctx, typed)
}

// value: the other Mac that lists a VM: the one named, when it lists that
// VM; else, none named, the one other Mac whose VM bears the name, two or
// more refused naming each; none, an empty name, when All machines cannot
// be read.
func (s *Machinist) holderOf(ctx context.Context, vm, on string) (string, error) {
	var macs []model.MacView
	if allMachines, listed := s.AllMachines(ctx, false); listed == nil {
		macs = allMachines.Macs
	}
	var holders, silent []string
	for _, h := range macs {
		if h.ThisMac || on != "" && h.Name != on {
			continue
		}
		if slices.ContainsFunc(h.VMs, func(v model.VM) bool { return v.Name == vm }) {
			holders = append(holders, h.Name)
			if !h.Reachable {
				silent = append(silent, h.Name)
			}
		}
	}
	switch len(holders) {
	case 0:
		return "", nil
	case 1:
		return holders[0], nil
	}
	return "", call.Ambiguous(vm, holders, silent)
}
