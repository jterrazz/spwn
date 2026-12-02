package root

import (
	"context"

	"spwn.sh/core/engine/system/contract"
)

// value: root in a guest Spwn made, whose user `admin` is locked down and runs `sudo -n` asking nothing: the engine
// runs it there itself, over the machine's own run.
type Guest struct {
	Name string
	// value: what the record the host keeps of the machine says: Spwn made it.
	Made bool
	Run  func(ctx context.Context, argv []string) (contract.Ran, error)
}

// invariant: whether Spwn made a machine is read from a record the host keeps, never from anything inside the guest,
// which the guest itself could write. A guest that record does not say Spwn made, and one with no record, are
// refused before anything runs; one Spwn made is asked nothing, since its `sudo -n` asks no one.
func (g Guest) Authorize(_ context.Context, steps []contract.Admin) (contract.Authorized, error) {
	if !g.Made || g.Run == nil {
		return nil, contract.NotMade.Of(g.Name)
	}
	if err := sound(steps); err != nil {
		return nil, err
	}
	return &guestRoot{run: g.Run, steps: steps}, nil
}

type guestRoot struct {
	run   func(ctx context.Context, argv []string) (contract.Ran, error)
	steps []contract.Admin
	ended bool
}

// invariant: a command is its program and its words behind `sudo -n --`, run in the guest; what the guest's run does
// not carry, a folder and an environment, it is not given.
func (g *guestRoot) Run(ctx context.Context, command contract.Command) (contract.Ran, error) {
	if g.ended || !authorized(g.steps, command) {
		return contract.Ran{}, contract.RootRefused.Of(command.Program)
	}
	words, err := argv(command, "sudo", "-n")
	if err != nil {
		return contract.Ran{}, err
	}
	return g.run(ctx, words)
}

func (g *guestRoot) End(context.Context) error {
	g.ended = true
	return nil
}
