package command

import (
	"context"
	"encoding/json"
	"errors"
	"slices"

	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/core/engine/link"
	"spwn.sh/core/kernel/call"
	kernel "spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	machines "spwn.sh/core/machine/machine/contract"
)

// invariant: `machines ssh` and `machines exec` ask the engine how the machine is reached, then run the owner's own
// ssh at this terminal on Spwn's own configuration alone (`-F`), so his own file never adds a forwarding to them; the
// exit is ssh's, which is the command's, and 255 when ssh itself failed. `machines ssh` opens a session only with a
// person at this terminal, and is refused otherwise before the engine is asked. `machines exec` hands the command as
// its words, each quoted whole for the machine's shell, so no word is read as more than one, nor as a command of this
// Mac. A refusal of the engine, Spwn closed included, is said before ssh runs.
func (r Run) reached(ctx context.Context, out gateway.Output, args []string) (int, bool) {
	exit := int(failure.ExitOK)
	session := func(ctx context.Context, machine string, words func(reached machines.Reached) []string) error {
		reached, err := r.reach(ctx, machine)
		if err != nil {
			return err
		}
		exit, err = r.Seat.Session(ctx, r.SSH, words(reached))
		return err
	}
	program := kernel.Program{Name: r.Name, Calls: []call.Handler{
		call.Bind(machines.SSH, func(ctx context.Context, in machines.MachineInput) (machines.Reached, error) {
			return machines.Reached{}, session(ctx, in.Machine, func(reached machines.Reached) []string {
				return []string{"-F", reached.Config, "-t", reached.Machine}
			})
		}),
		call.Bind(machines.Exec, func(ctx context.Context, in machines.ExecInput) (machines.Reached, error) {
			line, err := link.Quoted(in.Command)
			if err != nil {
				return machines.Reached{}, machines.BadCommand.Because(in.Machine, err)
			}
			return machines.Reached{}, session(ctx, in.Machine, func(reached machines.Reached) []string {
				return []string{"-F", reached.Config, "-T", reached.Machine, "--", line}
			})
		}),
	}}
	named, found := program.Named(args)
	if !found || r.SSH == "" {
		return 0, false
	}
	if named == machines.SSH.Name && !slices.ContainsFunc(args, helps) && (r.Seat == nil || !r.Seat.Here()) {
		out.Refuse(gateway.Refusal{Code: r.NeedsTerminal.ID, Type: string(failure.Refused), When: r.NeedsTerminal.Says, Exit: r.NeedsTerminal.Exit})
		return r.NeedsTerminal.Exit, true
	}
	helped := false
	err := program.Answer(ctx, args, func(a kernel.Answer) {
		if a.Call == "" {
			helped = true
			out.Answer(gateway.Answer{Words: a.Words})
		}
	})
	switch {
	case errors.Is(err, gateway.Closed):
		out.Refuse(gateway.Refusal{Code: r.NotOpen.ID, Type: r.NotOpen.ID, When: r.NotOpen.Says, Exit: r.NotOpen.Exit})
		return r.NotOpen.Exit, true
	case err != nil:
		return refuse(out, err), true
	case helped:
		return int(failure.ExitOK), true
	}
	return exit, true
}

// invariant: `internal pipe` asks the engine where the machine runs now, then carries the session between its
// standard streams and the machine's port 22, and prints nothing else: every refusal is said on the stream of
// refusals before the first byte. It verifies nothing itself: the host key is the owner's ssh's to hold to the pin.
func (r Run) Pipe(ctx context.Context, out gateway.Output, machine string) int {
	reached, err := r.reach(ctx, machine)
	switch {
	case errors.Is(err, gateway.Closed):
		out.Refuse(gateway.Refusal{Code: r.NotOpen.ID, Type: r.NotOpen.ID, When: r.NotOpen.Says, Exit: r.NotOpen.Exit})
		return r.NotOpen.Exit
	case err != nil:
		return refuse(out, err)
	case r.Carry == nil:
		return refuse(out, machines.HostFailed.Of(machine))
	}
	if err := r.Carry(ctx, reached.Address); err != nil {
		return refuse(out, machines.HostFailed.Because(machine, err))
	}
	return int(failure.ExitOK)
}

func (r Run) reach(ctx context.Context, machine string) (machines.Reached, error) {
	var reached machines.Reached
	var read error
	err := r.Engine.Ask(ctx, []string{"machines", "ssh", machine}, func(a gateway.Answer) {
		raw, err := json.Marshal(a.Document)
		if err == nil {
			err = json.Unmarshal(raw, &reached)
		}
		read = err
	})
	if err == nil {
		err = read
	}
	return reached, err
}
