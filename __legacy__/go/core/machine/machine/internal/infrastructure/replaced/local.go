package replaced

import (
	"context"
	"slices"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: this Mac itself beside the machines the released Spwn runs on it: listed first, always running, and read
// through the door the host runs its programs by, with the same environment and no login. The rest is the host's.
type Local struct {
	*Host
}

func (l Local) Machines(ctx context.Context) ([]domain.Machine, error) {
	fleet, err := l.Host.Machines(ctx)
	if err != nil {
		return nil, err
	}
	return slices.Concat([]domain.Machine{{Name: extension.ThisMac, State: domain.Running}}, fleet), nil
}

// invariant: a command on this Mac is its program and its words, run by the door as they were given, never through
// `ssh` nor a shell; any other machine is the host's.
func (l Local) Run(ctx context.Context, name string, command []string) (string, int, error) {
	if name != extension.ThisMac {
		return l.Host.Run(ctx, name, command)
	}
	if len(command) == 0 {
		return "", 0, NotRead{Machine: name, Reason: "it was asked to run nothing"}
	}
	ctx, cancel := context.WithTimeout(ctx, logging)
	defer cancel()
	ran, err := l.Host.Runner.Run(ctx, system.Command{Program: command[0], Args: command[1:], Env: l.env()})
	if err != nil {
		return "", 0, err
	}
	return ran.Output, ran.Exit, nil
}
