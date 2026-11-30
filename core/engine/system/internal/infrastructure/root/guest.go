package root

import (
	"context"
	"slices"

	"spwn.sh/core/engine/system/contract"
)

// value: root in a guest Spwn made, whose user `admin` is locked down and runs `sudo -n` asking nothing: the engine
// runs it there itself, over the machine's own run.
type Guest struct {
	Name string
	// value: what the machine's record says: Spwn made it.
	Made bool
	Run  func(ctx context.Context, argv []string) (contract.Ran, error)
}

// invariant: a guest whose record does not say Spwn made it is refused before anything runs; one Spwn made is asked
// nothing, since its `sudo -n` asks no one.
func (g Guest) Authorize(context.Context, []string) (contract.Authorized, error) {
	if !g.Made || g.Run == nil {
		return nil, contract.NotMade.Of(g.Name)
	}
	return &guestRoot{run: g.Run}, nil
}

type guestRoot struct {
	run   func(ctx context.Context, argv []string) (contract.Ran, error)
	ended bool
}

// invariant: a command is its program and its words behind `sudo -n`, run in the guest; what the guest's run does
// not carry, a folder and an environment, it is not given.
func (g *guestRoot) Run(ctx context.Context, command contract.Command) (contract.Ran, error) {
	if g.ended {
		return contract.Ran{}, contract.RootRefused.Of(command.Program)
	}
	return g.run(ctx, slices.Concat([]string{"sudo", "-n", command.Program}, command.Args))
}

func (g *guestRoot) End(context.Context) error {
	g.ended = true
	return nil
}
