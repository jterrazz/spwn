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
)

// value: the two calls the command line answers by running the owner's own ssh, by the names the engine declares them
// under; their declarations are the engine's, handed in `Run.Reaches`.
const (
	sshCall  = "machines.ssh"
	execCall = "machines.exec"
)

// value: what the engine answers of a machine the owner's ssh reaches: its name, its address now, and Spwn's own ssh
// configuration, as `machines.ssh` declares it.
type reached struct {
	Machine string `json:"machine"`
	Address string `json:"address"`
	Config  string `json:"config"`
}

// value: the input of `machines.ssh` and `machines.exec`, as the engine declares them.
type reachInput struct {
	Machine string   `json:"machine"`
	Command []string `json:"command"`
}

// value: a call declared by the engine and answered in this process.
type answeredHere struct {
	meta call.Meta
	do   func(ctx context.Context, in reachInput) error
}

func (a answeredHere) Meta() call.Meta { return a.meta }

func (a answeredHere) Invoke(ctx context.Context, raw json.RawMessage, _ func(document any)) (any, error) {
	var in reachInput
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &in); err != nil {
			return nil, err
		}
	}
	return nil, a.do(ctx, in)
}

// invariant: `machines ssh` and `machines exec` ask the engine the same call, which refuses what it declares, then run
// the owner's own ssh at this terminal on Spwn's own configuration alone (`-F`), so his own file never adds a
// forwarding to them; the exit is ssh's, which is the command's, and 255 when ssh itself failed. `machines ssh` opens
// a session only with a person at this terminal, and is refused otherwise before the engine is asked. `machines exec`
// hands the command as its words, each quoted whole for the machine's shell, so no word is read as more than one, nor
// as a command of this Mac. A refusal of the engine, Spwn closed included, is said before ssh runs.
func (r Run) reached(ctx context.Context, out gateway.Output, args []string) (int, bool) {
	exit := int(failure.ExitOK)
	var handlers []call.Handler
	for _, meta := range r.Reaches {
		switch meta.Name {
		case sshCall:
			handlers = append(handlers, answeredHere{meta, func(ctx context.Context, in reachInput) error {
				got, err := r.reach(ctx, []string{"machines", "ssh", in.Machine})
				if err != nil {
					return err
				}
				exit, err = r.Seat.Session(ctx, r.SSH, []string{"-F", got.Config, "-t", got.Machine})
				return err
			}})
		case execCall:
			handlers = append(handlers, answeredHere{meta, func(ctx context.Context, in reachInput) error {
				got, err := r.reach(ctx, append([]string{"machines", "exec", in.Machine, "--"}, in.Command...))
				if err != nil {
					return err
				}
				line, err := link.Quoted(in.Command)
				if err != nil {
					return err
				}
				exit, err = r.Seat.Session(ctx, r.SSH, []string{"-F", got.Config, "-T", got.Machine, "--", line})
				return err
			}})
		}
	}
	program := kernel.Program{Name: r.Name, Calls: handlers}
	named, found := program.Named(args)
	if !found || r.SSH == "" {
		return 0, false
	}
	if named == sshCall && !slices.ContainsFunc(args, helps) && (r.Seat == nil || !r.Seat.Here()) {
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
	got, err := r.reach(ctx, []string{"machines", "ssh", machine})
	if err == nil {
		err = r.Carry(ctx, got.Address)
	}
	switch {
	case errors.Is(err, gateway.Closed):
		out.Refuse(gateway.Refusal{Code: r.NotOpen.ID, Type: r.NotOpen.ID, When: r.NotOpen.Says, Exit: r.NotOpen.Exit})
		return r.NotOpen.Exit
	case err != nil:
		return refuse(out, err)
	}
	return int(failure.ExitOK)
}

func (r Run) reach(ctx context.Context, words []string) (reached, error) {
	var got reached
	var read error
	err := r.Engine.Ask(ctx, words, func(a gateway.Answer) {
		raw, err := json.Marshal(a.Document)
		if err == nil {
			err = json.Unmarshal(raw, &got)
		}
		read = err
	})
	if err == nil {
		err = read
	}
	return got, err
}
