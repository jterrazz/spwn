package calls

import (
	"context"
	"errors"
	"slices"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"

	"github.com/jterrazz/studio-station/apps/engine/machines/contract"
)

func (s *Machinist) SSHBlocks(ctx context.Context, f model.AllMachines) error {
	// hazard: the blocks of machines the fleet no longer holds are pruned only when
	// every host answered; an unreachable host's VMs are unknown, not gone. A
	// VM user the rule refuses writes no block at all, so the file keeps the
	// last blocks it was right about.
	cfg, err := s.prefs()
	if err != nil {
		return err
	}
	var blocks []contract.MachineBlock
	var ambiguous []string
	complete := true
	key := cfg.Macs[cfg.ThisMachine].Key
	if why := contract.UnwritableKey(cfg.ThisMachine, key); why != "" {
		return &model.BadSSHTargetError{Why: why}
	}
	for _, mac := range f.Macs {
		complete = complete && mac.Reachable
		if !mac.ThisMac {
			h := cfg.Macs[mac.Name]
			blocks = append(blocks, contract.MachineBlock{Name: mac.Name, User: h.User, Key: h.Key})
		}
		for _, vm := range mac.VMs {
			user, bad := s.guestUser(cfg, mac.Name)
			if bad != nil {
				return bad
			}
			// invariant: every VM has the block of its full address; the bare
			// name's block is This Mac's own VM of that name, else the one VM
			// of All machines that bears it, and none when two other Macs do.
			address := machine.Ref{Name: vm.Name, On: mac.Name}.Address()
			blocks = append(blocks, contract.MachineBlock{Name: address, User: user, Key: key, Behind: mac.Name, ThisMac: mac.ThisMac, VM: vm.Name})
			if mac.ThisMac || model.Address(f, mac.Name, vm.Name) == vm.Name {
				blocks = append(blocks, contract.MachineBlock{Name: vm.Name, User: user, Key: key, Behind: mac.Name, ThisMac: mac.ThisMac})
			} else {
				ambiguous = append(ambiguous, vm.Name)
			}
		}
	}
	if complete {
		return blocksFailure(s.o.SSHConfig.Replace(ctx, blocks), false)
	}
	// invariant: a bare name two other Macs now hold loses its block even
	// while a Mac is silent; removing a bare alias never strands a machine,
	// its address block stays.
	if gone := bareGone(ambiguous, blocks); len(gone) > 0 {
		if err := s.o.SSHConfig.Remove(ctx, gone...); err != nil {
			return blocksFailure(err, false)
		}
	}
	return blocksFailure(s.o.SSHConfig.Put(ctx, blocks), false)
}

func bareGone(ambiguous []string, blocks []contract.MachineBlock) []string {
	var gone []string
	for _, name := range ambiguous {
		if !slices.Contains(gone, name) && !slices.ContainsFunc(blocks, func(b contract.MachineBlock) bool { return b.Name == name }) {
			gone = append(gone, name)
		}
	}
	return gone
}

func blocksFailure(err error, rolledBack bool) error {
	if err == nil {
		return nil
	}
	var refused *contract.SSHConfigError
	if errors.As(err, &refused) {
		return &model.SSHConfigError{Path: refused.Path, Cause: refused.Cause, RolledBack: rolledBack}
	}
	return &model.SSHConfigError{Cause: err, RolledBack: rolledBack}
}
