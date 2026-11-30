package application

import (
	"context"

	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/findings/internal/domain"
)

// value: what one check found on a machine: what it says, and the repair.
type Found struct {
	Says   string
	Repair string
}

// value: a check a part of the program gave, read on a machine by its name.
type Check struct {
	Name string
	Read func(ctx context.Context, machine string) ([]Found, error)
}

type Findings struct {
	// invariant: every check the program was given is read on every machine that is there, in the order it was given;
	// none is known here by name.
	Checks []Check
	// value: the names of the machines that are there; nil when no space gave any.
	Machines func(ctx context.Context) ([]string, error)
}

func (f Findings) machines(ctx context.Context) ([]string, error) {
	if f.Machines == nil {
		return nil, nil
	}
	return f.Machines(ctx)
}

func (f Findings) of(ctx context.Context, machine string) []contract.Need {
	var needs []contract.Need
	for _, check := range f.Checks {
		found, err := check.Read(ctx, machine)
		if err != nil {
			needs = append(needs, domain.Unread(machine, check.Name, err))
			continue
		}
		for _, one := range found {
			needs = append(needs, contract.Need{Machine: machine, Check: check.Name, Says: one.Says, Repair: one.Repair})
		}
	}
	return needs
}

func (f Findings) List(ctx context.Context, _ contract.NoInput) (contract.Needs, error) {
	machines, err := f.machines(ctx)
	if err != nil {
		return contract.Needs{}, contract.Unread.Because("the machines", err)
	}
	needs := []contract.Need{}
	for _, machine := range machines {
		needs = append(needs, f.of(ctx, machine)...)
	}
	return contract.Needs{Needs: domain.Ranked(needs), Counts: domain.Counted(machines, needs)}, nil
}

// value: how many needs one machine has, for the tree that shows it beside the machine.
func (f Findings) Count(ctx context.Context, machine string) int {
	return len(f.of(ctx, machine))
}
