package application

import (
	"context"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/servers/contract"
	"spwn.sh/extensions/servers/internal/domain"
)

// value: the history that keeps the check of a server, its last word alone, kept when the server is disabled so the
// next enable finds it.
const Checks = "check"

type kept struct {
	Check string `json:"check"`
}

// invariant: whether a machine is a server is its switch of this extension, read and turned through the handle, in
// the order the engine reads it: the file it follows, then the memory, then off.
type Servers struct{}

func New() Servers { return Servers{} }

func (Servers) List(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Servers, error) {
	on, err := machine.TurnedOn(ctx)
	if err != nil || !on {
		return contract.Servers{Servers: []contract.Server{}}, err
	}
	server, err := read(ctx, machine)
	if err != nil {
		return contract.Servers{}, err
	}
	return contract.Servers{Servers: []contract.Server{server}}, nil
}

// invariant: a check that is none is refused before anything changes. A machine whose file names the extension is
// refused when the file says off, and changes nothing; when the file says on, it is a server already, and only its
// check is kept. The check is kept once the switch is on, never before.
func (Servers) Enable(ctx context.Context, machine extension.Machine, in contract.EnableInput) (contract.Server, error) {
	if in.Check != "" {
		if _, ok := domain.Parse(in.Check); !ok {
			return contract.Server{}, contract.BadCheck.Of(in.Check)
		}
	}
	file, err := machine.Turn(ctx, true)
	if err != nil {
		return contract.Server{}, err
	}
	if file != "" {
		on, err := machine.TurnedOn(ctx)
		if err != nil {
			return contract.Server{}, err
		}
		if !on {
			return contract.Server{}, contract.Declared.Of(file + ": servers: off")
		}
	}
	if in.Check != "" {
		if err := extension.Remember(ctx, machine, Checks, kept{Check: in.Check}); err != nil {
			return contract.Server{}, err
		}
	}
	return read(ctx, machine)
}

// invariant: a disable turns the switch off and changes nothing else: the machine keeps running, it is only read, and
// its check and every history are kept. A machine that is no server, and one whose file says it is, are refused, and
// nothing changes.
func (Servers) Disable(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Server, error) {
	on, err := machine.TurnedOn(ctx)
	if err != nil {
		return contract.Server{}, err
	}
	if !on {
		return contract.Server{}, contract.NotAServer.Of(machine.Name())
	}
	file, err := machine.Turn(ctx, false)
	if err != nil {
		return contract.Server{}, err
	}
	if file != "" {
		return contract.Server{}, contract.Declared.Of(file + ": servers: on")
	}
	server, err := read(ctx, machine)
	server.Server = false
	return server, err
}

// invariant: a server answers when a command runs on it; its check is asked only then, from the machine itself, and
// a check that does not answer is said, never acted on.
func read(ctx context.Context, machine extension.Machine) (contract.Server, error) {
	check, err := checked(ctx, machine)
	if err != nil {
		return contract.Server{}, err
	}
	server := contract.Server{Machine: machine.Name(), Server: true, Check: check}
	ran, err := machine.Run(ctx, "true")
	server.Up = err == nil && ran.Exit == 0
	parsed, set := domain.Parse(check)
	switch {
	case !server.Up:
		server.Health = contract.Unreached
	case !set:
		server.Health = contract.Unset
	default:
		ran, err := machine.Run(ctx, parsed.Probe()...)
		server.Health = contract.Silent
		if err == nil && ran.Exit == 0 {
			server.Health = contract.Answers
		}
	}
	return server, nil
}

func checked(ctx context.Context, machine extension.Machine) (string, error) {
	checks, err := extension.HistoryOf[kept](ctx, machine, Checks)
	if err != nil || len(checks) == 0 {
		return "", err
	}
	return checks[len(checks)-1].Check, nil
}
