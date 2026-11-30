package calls

import (
	"context"
	"errors"
	"slices"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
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
	var refused *model.BadSSHTargetError
	if _, bad := s.lookup(typed.Name); typed.On == "" && errors.As(bad, &refused) {
		return call.Target{}, bad
	}
	// invariant: what a name is on this Mac is read by lookup alone, the
	// read the Router's own resolution is given (wire's locate): a VM this
	// Mac holds before a Mac's short name, for ssh as for `--on`.
	known := call.Resolver{
		This: machine.Ref{Name: s.thisMac(cfg)},
		Kind: machine.Computer,
		Computer: func(name string) (string, bool) {
			m, err := s.lookup(name)
			return m.Name, err == nil && m.Kind == catalog.Mac
		},
		VM: func(name string) bool {
			m, err := s.lookup(name)
			return err == nil && m.Kind != catalog.Mac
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
// more refused naming each; none, an empty name, when none lists it and each
// one asked answered; refused as not checkable when All machines cannot be
// read, or when none lists it while one did not answer.
func (s *Machinist) holderOf(ctx context.Context, vm, on string) (string, error) {
	allMachines, unread := s.AllMachines(ctx, false)
	if unread == nil {
		// invariant: All machines lists the other Macs from the records and
		// leaves out those it could not read, so the records are read once
		// more after it: records that stopped reading mean a list that may
		// miss a Mac, never one that says no Mac holds the name.
		_, unread = s.prefs()
	}
	if unread != nil {
		// value: with All machines unread no Mac can be said to hold the
		// name or not: it cannot be checked, which is never "no machine".
		e := fail.New(fail.Failed, call.Unchecked, machine.Ref{Name: vm, On: on}.Address(), nil)
		e.Cause = unread
		return "", e
	}
	var holders, silent []string
	unanswered := false
	for _, h := range allMachines.Macs {
		if h.ThisMac || on != "" && h.Name != on {
			continue
		}
		unanswered = unanswered || !h.Reachable
		if slices.ContainsFunc(h.VMs, func(v model.VM) bool { return v.Name == vm }) {
			holders = append(holders, h.Name)
			if !h.Reachable {
				silent = append(silent, h.Name)
			}
		}
	}
	switch len(holders) {
	case 0:
		if unanswered {
			// value: a Mac that did not answer may hold the name: no Mac
			// lists it, which is not checked, never "no machine".
			return "", fail.New(fail.Failed, call.Unchecked, machine.Ref{Name: vm, On: on}.Address(), nil)
		}
		return "", nil
	case 1:
		return holders[0], nil
	}
	return "", call.Ambiguous(vm, holders, silent)
}
